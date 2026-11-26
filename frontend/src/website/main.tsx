import { createRoot } from "react-dom/client";
import App from "./App";
import "@fontsource/press-start-2p/latin-400.css";
import "@fontsource/dm-mono/latin-400.css";
import "@fontsource/dm-mono/latin-500.css";
import "./styles.css";
import "./readability.css";
import "./simulator-layout.css";
createRoot(document.getElementById("root")!).render(<App />);
