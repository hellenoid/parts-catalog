'use client';

import { useState, useEffect, RefObject } from 'react';
import { Fab, Zoom } from '@mui/material';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';

interface ScrollToTopProps {
  scrollableContainerRef?: RefObject<HTMLElement | null>;
}

export default function ScrollToTop({ scrollableContainerRef }: ScrollToTopProps) {
  const [isVisible, setIsVisible] = useState(false);

  const toggleVisibility = () => {
    const element = scrollableContainerRef?.current;
    if (element) {
      if (element.scrollTop > 300) {
        setIsVisible(true);
      } else {
        setIsVisible(false);
      }
    } else {
      if (window.pageYOffset > 300) {
        setIsVisible(true);
      } else {
        setIsVisible(false);
      }
    }
  };

  const scrollToTop = () => {
    const element = scrollableContainerRef?.current;
    if (element) {
      element.scrollTo({
        top: 0,
        behavior: 'smooth',
      });
    } else {
      window.scrollTo({
        top: 0,
        behavior: 'smooth',
      });
    }
  };

  useEffect(() => {
    const element = scrollableContainerRef?.current || window;
    element.addEventListener('scroll', toggleVisibility);

    return () => {
      element.removeEventListener('scroll', toggleVisibility);
    };
  }, [scrollableContainerRef]);

  return (
    <Zoom in={isVisible}>
      <Fab
        color="primary"
        size="small"
        onClick={scrollToTop}
        sx={{
          position: 'fixed',
          bottom: 16,
          right: 16,
          opacity: 0.7,
          zIndex: 1300,
        }}
      >
        <KeyboardArrowUpIcon />
      </Fab>
    </Zoom>
  );
} 
