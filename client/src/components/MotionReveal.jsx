import { motion } from "framer-motion";

const MotionDiv = motion.div;
const EASE_STUDIO = [0.22, 1, 0.36, 1];

export function BlurReveal({
  children,
  className = "",
  delay = 0,
  y = 18,
  blur = 10,
  duration = 0.55,
}) {
  return (
    <MotionDiv
      initial={{ opacity: 0, y, filter: `blur(${blur}px)` }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, amount: 0.06 }}
      transition={{ duration, delay, ease: EASE_STUDIO }}
      className={className}
    >
      {children}
    </MotionDiv>
  );
}

export function HeroBlurMount({
  children,
  className = "",
  delay = 0,
  y = 14,
  blur = 12,
  duration = 0.6,
}) {
  return (
    <MotionDiv
      initial={{ opacity: 0, y, filter: `blur(${blur}px)` }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{ duration, delay, ease: EASE_STUDIO }}
      className={className}
    >
      {children}
    </MotionDiv>
  );
}
