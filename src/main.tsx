import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "../global.css";
import { Provider } from "react-redux";
import { store } from "@/redux/store.ts";
import { captureInviteCode } from "@/utils/invite";
import { recordVisit } from "@/utils/visit";
import { api } from "@/api/api";
import { reloadOnNewVersion } from "@/utils/newVersion";

reloadOnNewVersion();
// Before the invite code is taken out of the address
recordVisit(api.recordVisit);
captureInviteCode();

createRoot(document.getElementById("root")!).render(
  <Provider store={store}>
    <App />
  </Provider>
);
