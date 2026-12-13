import { motion } from 'framer-motion'
import { SPRING_SNAPPY } from '../../design-system/motion'
import { useTheme } from '../../context/ThemeContext'

export default function FluidSelection({ group }) {
  const { reducedMotion } = useTheme()
  return (
    <motion.span
      aria-hidden="true"
      className="fluid-selection"
      layoutId={reducedMotion ? undefined : group}
      transition={SPRING_SNAPPY}
    />
  )
}
