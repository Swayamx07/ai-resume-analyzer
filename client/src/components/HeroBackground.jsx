import { motion, useScroll, useTransform } from "framer-motion";

const MotionDiv = motion.div;

export default function HeroBackground({ variant = "light" }) {
  const { scrollY } = useScroll();
  const warmOrbY = useTransform(scrollY, [0, 1200], [0, 110]);
  const mintOrbY = useTransform(scrollY, [0, 1200], [0, -80]);
  const ringScale = useTransform(scrollY, [0, 900], [1, 1.08]);
  const ringOpacity = useTransform(scrollY, [0, 700], [1, 0.35]);

  if (variant === "hero") {
    return (
      <div
        className="absolute inset-0 overflow-hidden pointer-events-none select-none"
        aria-hidden="true"
      >
        {/* Subtle studio desk dot pattern + soft radial warmth on light porcelain */}
        <div
          className="absolute inset-0 opacity-60"
          style={{
            backgroundImage:
              "radial-gradient(rgba(29, 29, 31, 0.11) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 50% 42%, rgba(255, 255, 255, 0.9) 0%, rgba(245, 245, 242, 0.45) 55%, rgba(245, 245, 242, 0.96) 100%)",
          }}
        />

        {/* Scroll-linked blurry ambient light blooms */}
        <MotionDiv
          style={{ y: warmOrbY }}
          className="absolute -top-24 -left-16 w-[420px] h-[420px] rounded-full bg-[#EB3E2D]/[0.07] blur-[90px]"
        />
        <MotionDiv
          style={{ y: mintOrbY }}
          className="absolute -bottom-24 -right-12 w-[460px] h-[460px] rounded-full bg-[#77D896]/[0.14] blur-[95px]"
        />

        {/* Subtle faint drafting guide rings reacting gently to scroll */}
        <MotionDiv
          style={{ scale: ringScale, opacity: ringOpacity }}
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] h-[560px] sm:w-[760px] sm:h-[760px] rounded-full border border-[#1D1D1F]/[0.05]"
        />
        <MotionDiv
          style={{ scale: ringScale, opacity: ringOpacity }}
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[360px] h-[360px] sm:w-[500px] sm:h-[500px] rounded-full border border-[#EB3E2D]/[0.08]"
        />
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 overflow-hidden -z-10 pointer-events-none"
      aria-hidden="true"
    >
      <MotionDiv
        style={{ y: warmOrbY }}
        className="absolute -top-32 right-[12%] w-[440px] h-[440px] rounded-full bg-[#EB3E2D]/[0.045] blur-[110px]"
      />
      <MotionDiv
        style={{ y: mintOrbY }}
        className="absolute top-[42%] -left-24 w-[480px] h-[480px] rounded-full bg-[#77D896]/[0.09] blur-[120px]"
      />
      <div className="absolute -top-48 left-1/2 -translate-x-1/2 w-[960px] h-[960px] rounded-full border border-[#1D1D1F]/[0.045]" />
      <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[680px] h-[680px] rounded-full border border-[#1D1D1F]/[0.035]" />
    </div>
  );
}
