import { ArrowRight, Layers, Sparkles } from "lucide-react";
import type { NavModule } from "../../types/accounting";

interface ComingSoonModuleProps {
  title: string;
  stage: string;
  description: string;
  highlights: string[];
  onNavigate: (module: NavModule) => void;
}

export function ComingSoonModule({
  title,
  stage,
  description,
  highlights,
  onNavigate,
}: ComingSoonModuleProps) {
  return (
    <div className="max-w-3xl mx-auto py-12 px-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-card">
        <div className="flex items-center gap-2.5 mb-5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-[#D97706] border border-amber-200/80">
            <Sparkles className="w-3.5 h-3.5" />
            Coming in {stage}
          </span>
          <span className="text-xs text-slate-400 font-medium">VeloLedger Roadmap</span>
        </div>

        <h2 className="text-2xl font-bold text-[#0F172A] tracking-tight">{title}</h2>
        <p className="text-slate-600 text-sm mt-2 leading-relaxed">{description}</p>

        <div className="mt-6 pt-6 border-t border-slate-100">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-2">
            <Layers className="w-3.5 h-3.5" />
            Planned Capabilities
          </h3>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {highlights.map((item) => (
              <li
                key={item}
                className="flex items-center gap-2.5 text-sm text-slate-700 bg-[#F8FAFC] border border-slate-200/70 rounded-lg px-3.5 py-2.5"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-7 flex items-center gap-3">
          <button
            onClick={() => onNavigate("command-centre")}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F172A] text-white text-sm font-medium hover:bg-slate-800 transition-colors"
          >
            Back to Command Centre
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => onNavigate("accounts")}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors"
          >
            Open Chart of Accounts
          </button>
        </div>
      </div>
    </div>
  );
}
