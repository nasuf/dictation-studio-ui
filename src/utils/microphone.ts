// Microphone capture for voice input: 16 kHz mono PCM16 little-endian chunks of about 100 ms.

const TARGET_RATE = 16000;
const CHUNK_SAMPLES = TARGET_RATE / 10;

// Runs on the audio thread: downsample to 16 kHz by averaging and post Int16 chunks
const WORKLET_SOURCE = `
class Pcm16Capture extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.ratio = sampleRate / ${TARGET_RATE};
    this.buffer = new Int16Array(${CHUNK_SAMPLES});
    this.length = 0;
    this.carry = 0;
    this.sum = 0;
    this.count = 0;
  }
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel) return true;
    for (let i = 0; i < channel.length; i++) {
      this.sum += channel[i];
      this.count++;
      this.carry += 1;
      if (this.carry >= this.ratio) {
        this.carry -= this.ratio;
        const sample = Math.max(-1, Math.min(1, this.sum / this.count));
        this.sum = 0;
        this.count = 0;
        this.buffer[this.length++] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
        if (this.length === this.buffer.length) {
          this.port.postMessage(this.buffer.buffer, [this.buffer.buffer]);
          this.buffer = new Int16Array(${CHUNK_SAMPLES});
          this.length = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor("pcm16-capture", Pcm16Capture);
`;

export interface Microphone {
  // For drawing the input level
  analyser: AnalyserNode;
  stop: () => void;
}

// The input device picked by the user (MicDevicePicker), or none for the system default
const DEVICE_KEY = "voiceInputDevice";
export const getMicrophoneDevice = () => localStorage.getItem(DEVICE_KEY) || "";
export const setMicrophoneDevice = (deviceId: string) =>
  deviceId ? localStorage.setItem(DEVICE_KEY, deviceId) : localStorage.removeItem(DEVICE_KEY);

const openStream = (deviceId: string) =>
  navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
    },
  });

// The picked device, or the system default when it is gone (an iPhone that disconnected)
const openPickedStream = async () => {
  const deviceId = getMicrophoneDevice();
  try {
    return await openStream(deviceId);
  } catch (e: any) {
    if (!deviceId || (e?.name !== "OverconstrainedError" && e?.name !== "NotFoundError")) throw e;
    return openStream("");
  }
};

export async function startMicrophone(onChunk: (pcm: ArrayBuffer) => void): Promise<Microphone> {
  const stream = await openPickedStream();
  const context = new AudioContext();
  const url = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: "application/javascript" }));
  try {
    await context.audioWorklet.addModule(url);
  } finally {
    URL.revokeObjectURL(url);
  }
  const source = context.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(context, "pcm16-capture");
  node.port.onmessage = (event) => onChunk(event.data as ArrayBuffer);
  source.connect(node);
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser);
  return {
    analyser,
    stop: () => {
      node.port.onmessage = null;
      source.disconnect();
      node.disconnect();
      stream.getTracks().forEach((track) => track.stop());
      context.close();
    },
  };
}
