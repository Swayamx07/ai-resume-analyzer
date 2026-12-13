export default function HeroBackground() {
    return (
        <div className="absolute inset-0 overflow-hidden -z-10 pointer-events-none" aria-hidden="true">
            <div
                className="
                    absolute w-[1100px] h-[1100px] rounded-full
                    border border-sky-500/15
                    top-[-680px] left-1/2 -translate-x-1/2
                "
            />
            <div
                className="
                    absolute w-[1380px] h-[1380px] rounded-full
                    border border-blue-500/10
                    top-[-640px] left-1/2 -translate-x-1/2
                "
            />
            <div
                className="
                    absolute w-[1660px] h-[1660px] rounded-full
                    border border-slate-500/10
                    top-[-600px] left-1/2 -translate-x-1/2
                "
            />
        </div>
    );
}
