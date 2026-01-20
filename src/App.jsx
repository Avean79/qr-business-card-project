import { useState } from "react";
import Home from "./Home";
import QRBusinessCardStudio from "./QRBusinessCardStudio";

export default function App() {
    const [start, setStart] = useState(false);

    if (!start) return <Home onStart={() => setStart(true)} />;

    return <QRBusinessCardStudio />;
}
