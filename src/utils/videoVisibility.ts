import type { Video } from "./type";

interface BatchVisibilityResponse {
  results?: { video_id: string; success: boolean; message?: string }[];
  error_count: number;
  success_count: number;
}

// Match by ID: the backend processes videos concurrently. A 200 response
// can include failures, or omit a video removed after the dialog opened.
export function checkBatchVisibility(
  requested: Pick<Video, "video_id" | "title">[],
  response: BatchVisibilityResponse,
  saved: Pick<Video, "video_id" | "visibility">[],
  target: string
) {
  const responses = new Map(response.results?.map((r) => [r.video_id, r]));
  const visibilities = new Map(saved.map((v) => [v.video_id, v.visibility]));
  const rows = requested.map(({ video_id, title }) => {
    const result = responses.get(video_id);
    const success = result?.success && visibilities.get(video_id) === target;
    const status = success ? "success" as const : "error" as const;
    let message = result?.message;
    if (!result) message = "No result returned for this video";
    else if (result.success && !success) message = "Could not verify the new visibility";
    return { video_id, title, status, message };
  });
  const complete = requested.length > 0 &&
    response.error_count === 0 &&
    response.success_count === requested.length &&
    saved.length === requested.length &&
    rows.every((row) => row.status === "success");
  return { rows, complete };
}
