import React from 'react';

interface ScrollMouseCueProps {
  label: string;
  sublabel?: string;
  compact?: boolean;
  onClick?: () => void;
  testId?: string;
}

/**
 * Visible champagne scroll-wheel cue communicating full-screen vertical scroll
 * and primary tap affordances without obstructing the 3D architectural stage.
 */
export const ScrollMouseCue: React.FC<ScrollMouseCueProps> = ({
  label,
  sublabel,
  compact = false,
  onClick,
  testId,
}) => {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={compact ? 'scroll-mouse-cue is-compact' : 'scroll-mouse-cue'}
      data-testid={testId}
      aria-label={sublabel ? `${label} — ${sublabel}` : label}
    >
      <span className="scroll-mouse-shell" aria-hidden="true">
        <span className="scroll-mouse-wheel" />
      </span>
      <span className="scroll-mouse-copy">
        <strong>{label}</strong>
        {sublabel && <small>{sublabel}</small>}
      </span>
      <span className="scroll-mouse-arrow" aria-hidden="true">
        ↓
      </span>
    </Tag>
  );
};
