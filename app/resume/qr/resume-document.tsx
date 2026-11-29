"use client";

import type { CandidateResume } from "@/lib/resume/model";
import { resumeDocumentBlocks } from "@/lib/resume/document-content";

export default function ResumeDocument({ resume }: { resume: CandidateResume }) {
  return (
    <section className="resume-print-area mx-auto max-w-3xl rounded-xl border bg-white p-6 text-slate-900 shadow-sm sm:p-10">
      <div className="resume-document space-y-2">
        {resumeDocumentBlocks(resume).map((block, index) => {
          if (block.type === "name") return <h2 key={index} className="text-2xl font-bold">{block.text}</h2>;
          if (block.type === "contact") return <p key={index} className="text-sm">{block.text}</p>;
          if (block.type === "heading") return <h3 key={index} className="border-b border-slate-300 pt-4 text-base font-bold uppercase tracking-wide">{block.text}</h3>;
          if (block.type === "entry") return <p key={index} className="pt-2 text-sm font-semibold">{block.text}</p>;
          if (block.type === "bullet") return <p key={index} className="pl-4 text-sm before:content-['•_']">{block.text}</p>;
          return <p key={index} className="whitespace-pre-wrap text-sm leading-relaxed">{block.text}</p>;
        })}
      </div>
    </section>
  );
}
