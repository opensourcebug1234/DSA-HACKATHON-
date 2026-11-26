import { createRoot } from "react-dom/client";
import DsaPage from "./DsaPage";
import "@fontsource/press-start-2p/latin-400.css";
import "@fontsource/dm-mono/latin-400.css";
import "@fontsource/dm-mono/latin-500.css";
import "../website/styles.css";
import "./dsa.css";
createRoot(document.getElementById("root")!).render(<DsaPage />);
