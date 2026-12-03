import { CheckCircle2, AlertTriangle, XCircle, X } from "lucide-react";

export interface ToastMessage {
  id: number;
  type: "success" | "error" | "warning";
  title: string;
  description?: string;
}

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-md">
      {toasts.map((toast) => {
        const icon =
          toast.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
          ) : toast.type === "warning" ? (
            <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
          ) : (
            <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
          );

        const border =
          toast.type === "success"
            ? "border-emerald-200"
            : toast.type === "warning"
            ? "border-amber-200"
            : "border-rose-200";

        return (
          <div
            key={toast.id}
            className={`flex items-start gap-3 bg-white border ${border} rounded-xl px-4 py-3 shadow-elevated text-sm`}
          >
            {icon}
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-[#0F172A] leading-snug">{toast.title}</p>
              {toast.description && (
                <p className="text-slate-500 text-xs mt-0.5 leading-relaxed">{toast.description}</p>
              )}
            </div>
            <button
              onClick={() => onDismiss(toast.id)}
              className="text-slate-400 hover:text-slate-600 transition-colors p-0.5"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
