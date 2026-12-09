import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "../global.css";
import { Provider } from "react-redux";
import { store } from "@/redux/store.ts";
import { captureInviteCode } from "@/utils/invite";

captureInviteCode();

createRoot(document.getElementById("root")!).render(
  <Provider store={store}>
    <App />
  </Provider>
);
