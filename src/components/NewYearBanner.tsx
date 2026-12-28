import { ArrowUpRight, Sparkles } from 'lucide-react'

export default function NewYearBanner() {
  return (
    <section aria-labelledby="new-year-title" className="container-x relative mb-12 lg:mb-16">
      <div className="relative isolate overflow-hidden rounded-[28px] border border-amber-200/20 bg-[#080e25] shadow-[0_20px_80px_rgba(245,158,11,0.08)]">
        <picture className="absolute inset-0 -z-10">
          <source media="(max-width: 639px)" srcSet="/banners/new-year-2027-mobile.webp" />
          <img
            src="/banners/new-year-2027.webp"
            alt=""
            width="2172"
            height="724"
            fetchPriority="high"
            className="h-full w-full object-contain object-top sm:object-cover sm:object-center"
          />
        </picture>
        <div className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-b from-[#080e25]/10 via-transparent to-[#080e25]/90 sm:bg-gradient-to-r sm:from-[#080e25]/20 sm:via-transparent sm:to-transparent" />
        <div className="relative flex min-h-[520px] flex-col items-start justify-end px-6 pb-8 pt-52 sm:min-h-[300px] sm:max-w-[49%] sm:justify-center sm:px-8 sm:py-8 lg:min-h-[360px] lg:px-12">
          <p className="mb-3 inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.24em] text-amber-200 sm:text-xs">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> KEVIN ĐẦU TO · Hello 2027
          </p>
          <h2 id="new-year-title" className="font-display text-[2rem] font-extrabold leading-[1.12] tracking-tight text-white sm:text-3xl lg:text-[2.6rem]">
            Chúc mừng<br />
            <span className="text-amber-200">năm mới 2027!</span>
          </h2>
          <p className="mt-4 max-w-[23rem] text-sm leading-relaxed text-slate-200 lg:text-base">
            Chúc bạn một năm an khang, hạnh phúc và đầy cảm hứng sáng tạo.
          </p>
          <a href="#catalog" className="mt-5 inline-flex items-center gap-2 rounded-full border border-amber-100/30 bg-amber-100 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-200">
            Khám phá bộ sưu tập <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  )
}
