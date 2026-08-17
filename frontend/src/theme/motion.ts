export type MotionProfileName = 'snappy' | 'smooth' | 'elegant' | 'bouncy';

export const getMotionProfile = (profile: MotionProfileName) => {
  switch (profile) {
    case 'snappy':
      return { type: 'spring' as const, mass: 0.8, stiffness: 400, damping: 25 };
    case 'smooth':
      return { type: 'spring' as const, mass: 1, stiffness: 200, damping: 25 };
    case 'elegant':
      return { type: 'spring' as const, mass: 1.2, stiffness: 120, damping: 20 };
    case 'bouncy':
      return { type: 'spring' as const, mass: 1, stiffness: 300, damping: 15 };
    default:
      return { type: 'spring' as const, mass: 1, stiffness: 200, damping: 25 };
  }
};

export const cascadingMenuVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
    },
  },
};

export const cascadingMenuItemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { 
    opacity: 1, 
    y: 0,
    // The exact spring will be applied dynamically in the component
  },
};

export const drawerVariants = {
  hidden: { y: '100%' },
  visible: { 
    y: '0%', 
    // The exact spring will be applied dynamically in the component
  },
  exit: { 
    y: '100%',
    transition: { ease: 'easeInOut', duration: 0.2 } // Fast exit
  }
};
