import Link from 'next/link';
import {
  ArrowRight, ArrowUpRight, BookOpen, Brain, Clock3, FileText, FolderArchive, Sparkles, SlidersHorizontal,
} from 'lucide-react';

const suggestedQuestions = [
  'What have I been working toward lately?',
  'Find decisions I recorded about a project',
  'What should I follow up on this week?',
];

const workspaceCards = [
  { title: 'Journal', description: 'Capture a thought, meeting, or small decision before it slips away.', href: '/app/journal', action: 'Write a note', icon: BookOpen, tone: 'green' },
  { title: 'Source library', description: 'Return to the documents and notes you have made available to Debo.', href: '/app/library', action: 'Browse sources', icon: FolderArchive, tone: 'clay' },
  { title: 'Timeline', description: 'Explore memories in chronological context instead of starting from scratch.', href: '/app/timeline', action: 'Open timeline', icon: Clock3, tone: 'ink' },
];

export default function OverviewPage() {
  return (
    <div className="min-h-full bg-[#f7f6f2]">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-9 lg:px-10">
        <header className="mb-6 flex flex-col gap-3 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#e6e0d6] bg-white/80 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#716b60]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#3e766a]" />
              Your personal context
            </div>
            <h1 className="max-w-2xl font-serif text-3xl font-semibold tracking-tight text-[#1f2926] sm:text-4xl lg:text-[2.8rem]">
              A little more clarity, from everything you save.
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[#686e67] sm:text-base">
              Capture what matters. Ask what connects. Keep the original evidence close.
            </p>
          </div>
          <Link href="/app/settings/assistant" className="inline-flex w-fit items-center gap-2 rounded-full border border-[#ded9ce] bg-white px-4 py-2.5 text-sm font-medium text-[#344d45] transition hover:border-[#8fa79b] hover:bg-[#fbfaf7]">
            <SlidersHorizontal className="h-4 w-4" /> Personalize Debo
          </Link>
        </header>

        <section className="relative isolate overflow-hidden rounded-[28px] bg-[#183e38] p-6 text-white shadow-[0_20px_60px_-34px_rgba(20,51,45,0.8)] sm:p-9 lg:p-10">
          <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full border border-white/10" />
          <div className="pointer-events-none absolute -right-3 -top-12 h-44 w-44 rounded-full border border-white/10" />
          <div className="pointer-events-none absolute bottom-[-4rem] right-[18%] h-44 w-44 rounded-full bg-[#c78562]/20 blur-3xl" />
          <div className="relative grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
            <div>
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] px-3 py-1.5 text-xs text-[#d9e7df]">
                <Sparkles className="h-3.5 w-3.5" /> Ask Debo
              </div>
              <h2 className="max-w-xl font-serif text-3xl font-medium leading-tight tracking-tight sm:text-4xl">Your past has context. Let’s find it.</h2>
              <p className="mt-4 max-w-lg text-sm leading-6 text-[#d3e0d8] sm:text-base">
                Search your saved memories and follow the evidence back to its source. Your preferences shape how retrieved context is presented.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href="/app/ask" className="inline-flex items-center gap-2 rounded-full bg-[#f4eee3] px-5 py-3 text-sm font-semibold text-[#183e38] transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                  Ask a question <ArrowUpRight className="h-4 w-4" />
                </Link>
                <Link href="/app/journal" className="inline-flex items-center gap-2 rounded-full border border-white/25 px-5 py-3 text-sm font-medium text-white transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                  Capture a thought <BookOpen className="h-4 w-4" />
                </Link>
              </div>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/[0.06] p-4 backdrop-blur sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#d3e0d8]">Try a starting point</p>
                <Brain className="h-4 w-4 text-[#e4b393]" />
              </div>
              <div className="space-y-2">
                {suggestedQuestions.map(question => (
                  <Link key={question} href={'/app/ask?prompt=' + encodeURIComponent(question)} className="group flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#0e302b]/35 px-4 py-3 text-sm leading-5 text-[#f5f5ee] transition hover:border-white/25 hover:bg-white/[0.08] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                    <span>{question}</span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-[#b5c9bd] transition group-hover:translate-x-0.5" />
                  </Link>
                ))}
              </div>
              <p className="mt-4 text-[11px] leading-5 text-[#b7c9be]">Suggestions open as editable prompts. Debo should only report what it can support from your saved context.</p>
            </div>
          </div>
        </section>

        <section className="mt-10 sm:mt-12">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#8a8074]">Your workspace</p>
              <h2 className="mt-1 font-serif text-2xl font-medium tracking-tight text-[#27332d]">Capture, revisit, connect</h2>
            </div>
            <Link href="/app/library" className="hidden items-center gap-1 text-xs font-medium text-[#476b5d] hover:text-[#183e38] sm:inline-flex">Browse library <ArrowRight className="h-3.5 w-3.5" /></Link>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {workspaceCards.map(item => {
              const Icon = item.icon;
              const iconClass = item.tone === 'green'
                ? 'bg-[#e1ece4] text-[#365f50]'
                : item.tone === 'clay'
                  ? 'bg-[#f3e4d9] text-[#986345]'
                  : 'bg-[#e8e8e1] text-[#454e49]';
              return (
                <Link key={item.title} href={item.href} className="group flex min-h-[205px] flex-col rounded-2xl border border-[#e5e0d7] bg-white p-5 transition duration-200 hover:-translate-y-0.5 hover:border-[#b7c7bb] hover:shadow-[0_14px_36px_-28px_rgba(27,57,48,0.55)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#477765] sm:p-6">
                  <div className={'mb-5 flex h-10 w-10 items-center justify-center rounded-xl ' + iconClass}><Icon className="h-5 w-5" /></div>
                  <h3 className="text-base font-semibold text-[#26332e]">{item.title}</h3>
                  <p className="mt-2 flex-1 text-sm leading-6 text-[#73766e]">{item.description}</p>
                  <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#426b59]">{item.action}<ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" /></span>
                </Link>
              );
            })}
          </div>
        </section>

        <section className="mt-5 grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="rounded-2xl border border-[#e5e0d7] bg-[#fffdf9] p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f2e4d8] text-[#935f43]"><SlidersHorizontal className="h-5 w-5" /></div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-semibold text-[#27332d]">An assistant that sounds more like you need</h3>
                <p className="mt-2 text-sm leading-6 text-[#73766e]">Set the tone, decide how much context to see, and choose paragraph or bullet formatting.</p>
                <Link href="/app/settings/assistant" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#426b59] hover:text-[#183e38]">Adjust assistant style <ArrowRight className="h-4 w-4" /></Link>
              </div>
            </div>
          </div>
          <div className="rounded-2xl border border-[#e5e0d7] bg-white p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e1ece4] text-[#365f50]"><FileText className="h-5 w-5" /></div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-semibold text-[#27332d]">Evidence before confidence</h3>
                <p className="mt-2 text-sm leading-6 text-[#73766e]">Ask Debo keeps original memory excerpts and citation markers visible. If nothing relevant is retrieved, it should say so instead of inventing an answer.</p>
                <Link href="/app/ask" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#426b59] hover:text-[#183e38]">Explore your context <ArrowRight className="h-4 w-4" /></Link>
              </div>
            </div>
          </div>
        </section>
        <p className="mt-8 text-center text-[11px] leading-5 text-[#85877f]">This overview shows workspace destinations, not live service health or fabricated activity counts.</p>
      </div>
    </div>
  );
}
