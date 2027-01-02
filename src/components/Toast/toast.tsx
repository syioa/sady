import { onCleanup } from "solid-js";
import "./toast.css";
import { SVG_AlertTriangleFilled } from "../svg";

interface ToastProps {
  message: string;
  onDismiss: () => void;
  duration?: number;
}

export default function Toast({
  message,
  onDismiss,
  duration = 5000,
}: ToastProps) {
  const timer = setTimeout(onDismiss, duration);
  onCleanup(() => clearTimeout(timer));

  return (
    <div class="toast" role="alert">
      <span class="icon">
        <SVG_AlertTriangleFilled width="1.2em" height="1.2em" />
      </span>
      {message}
      <button class="toast-close" onClick={onDismiss} aria-label="Dismiss">
        ×
      </button>
    </div>
  );
}
