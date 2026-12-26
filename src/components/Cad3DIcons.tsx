import React from 'react';
import { ModifierType, Primitive3DKind } from '../types/three3d';

interface IconProps {
  className?: string;
}

/**
 * Unified CAD Duotone Blue + Slate Icon Language
 * Crisp technical lines inspired by AutoCAD / CorelDRAW / SolidWorks:
 * - Slate/currentColor outline for neutral/source geometry
 * - Cobalt blue (#2563eb / #3b82f6) outline + soft ice-blue translucent fill for active/target geometry
 */
const BLUE = '#2f72e0';
const BLUE_FILL = 'rgba(59, 130, 246, 0.24)';
const BLUE_FILL_STRONG = 'rgba(59, 130, 246, 0.38)';
const GRAY_FILL = 'rgba(148, 163, 184, 0.22)';

const SvgWrap: React.FC<{ className?: string; children: React.ReactNode }> = ({
  className = 'w-3.5 h-3.5 shrink-0',
  children,
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {children}
  </svg>
);

// ============================================================================
// CORE SIGNATURE CAD ICONS (matching attached reference style)
// ============================================================================

/** Isometric wireframe box with shaded blue bottom face + blue upward arrow */
export const CadExtrudeIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    {/* Base blue face */}
    <polygon points="4,17 10,20.5 20,17 14,13.5" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
    {/* Wireframe cube */}
    <path
      d="M4 17V8L10 11.5V20.5M20 17V8L14 4.5L4 8M10 11.5L20 8M14 4.5V13.5"
      stroke="currentColor"
      strokeOpacity="0.72"
      strokeWidth="1.15"
    />
    {/* Upward solid blue arrow */}
    <path d="M12 16.5V9" stroke={BLUE} strokeWidth="2.1" />
    <polygon points="12,6.2 8.6,10.6 15.4,10.6" fill={BLUE} stroke={BLUE} strokeWidth="0.6" />
  </SvgWrap>
);

/** Vertical symmetry line, slate triangle left, blue-filled triangle right */
export const CadMirrorIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <line x1="12" y1="3.5" x2="12" y2="20.5" stroke="currentColor" strokeOpacity="0.75" strokeWidth="1.35" />
    <polygon points="9.2,18.5 3.5,18.5 9.2,6.5" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.2" />
    <polygon points="14.8,18.5 20.5,18.5 14.8,6.5" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
  </SvgWrap>
);

/** Gray source square, right-angle arrow down, overlapping blue copy squares */
export const CadArrayIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <rect x="3" y="3.5" width="6.5" height="6.5" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.85" strokeWidth="1.2" />
    <path d="M11.5 6.5H15.5V10.5" stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.25" />
    <path d="M13.6 8.8L15.5 10.8L17.4 8.8" stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.25" />
    <rect x="11" y="11.5" width="6.2" height="6.2" fill={BLUE_FILL} stroke={BLUE} strokeWidth="1.2" />
    <rect x="14.2" y="14.2" width="6.8" height="6.8" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
  </SvgWrap>
);

/** Isometric blue plane with vertical up & down arrows */
export const CadSolidifyIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <path d="M12 9.5V3.2M9.5 5.6L12 3.1L14.5 5.6" stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.3" />
    <polygon points="3.5,14 9.5,9.5 20.5,9.5 14.5,14" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.3" />
    <path d="M12 14.8V20.8M9.5 18.4L12 20.9L14.5 18.4" stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.3" />
  </SvgWrap>
);

/** Clean circular blue arrow around small square pivot */
export const CadRotateIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <path d="M15.8 5.2A7.5 7.5 0 1 1 6.8 6.8" stroke={BLUE} strokeWidth="1.8" />
    <polygon points="6.2,3.8 11.2,4.4 8.2,8.8" fill={BLUE} stroke={BLUE} strokeWidth="0.6" />
    <rect x="10.4" y="10.4" width="3.2" height="3.2" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.85" strokeWidth="1.15" />
  </SvgWrap>
);

/** Overlapping blue circle + crisp neutral circle */
export const CadBooleanIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <circle cx="9.2" cy="10.2" r="5.6" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.35" />
    <circle cx="14.8" cy="13.8" r="5.6" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.72" strokeWidth="1.25" />
  </SvgWrap>
);

/** Sharp 4-way cobalt-blue arrow cross */
export const CadMoveIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <path d="M12 4.5V19.5M4.5 12H19.5" stroke={BLUE} strokeWidth="1.8" />
    <polygon points="12,2.2 9.4,5.8 14.6,5.8" fill={BLUE} />
    <polygon points="12,21.8 9.4,18.2 14.6,18.2" fill={BLUE} />
    <polygon points="2.2,12 5.8,9.4 5.8,14.6" fill={BLUE} />
    <polygon points="21.8,12 18.2,9.4 18.2,14.6" fill={BLUE} />
  </SvgWrap>
);

/** Isometric wall blocks with highlighted blue bridge face + diagonal blue arrow */
export const CadBridgeIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <polygon points="3.5,11.5 9.5,8.5 12.5,10 6.5,13" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.1" />
    <polygon points="3.5,11.5 6.5,13 6.5,19 3.5,17.5" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.1" />
    <polygon points="6.5,13 12.5,10 12.5,16 6.5,19" fill="rgba(148,163,184,0.12)" stroke="currentColor" strokeOpacity="0.75" strokeWidth="1.1" />
    <polygon points="11.5,9.5 14.5,8 17.5,9.5 14.5,11" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.2" />
    <polygon points="14.5,11 17.5,9.5 17.5,15.5 14.5,17" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.2" />
    <path d="M13 20.5L19 15.5" stroke={BLUE} strokeWidth="1.8" />
    <polygon points="20.6,14.2 16.8,14.7 19.4,17.8" fill={BLUE} />
  </SvgWrap>
);

/** Crisp 2x2 ice-blue squares with cobalt-blue outline */
export const CadGrid2x2Icon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <rect x="4" y="4" width="6.8" height="6.8" rx="0.6" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.35" />
    <rect x="13.2" y="4" width="6.8" height="6.8" rx="0.6" fill={BLUE_FILL} stroke={BLUE} strokeWidth="1.35" />
    <rect x="4" y="13.2" width="6.8" height="6.8" rx="0.6" fill={BLUE_FILL} stroke={BLUE} strokeWidth="1.35" />
    <rect x="13.2" y="13.2" width="6.8" height="6.8" rx="0.6" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.35" />
  </SvgWrap>
);

// ============================================================================
// PRIMITIVE ICONS
// ============================================================================

export function renderPrimitiveIcon(kind: Primitive3DKind, className = 'w-3.5 h-3.5 shrink-0') {
  switch (kind) {
    case 'cube':
      return (
        <SvgWrap className={className}>
          <polygon points="12,3.5 20,7.8 12,12 4,7.8" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
          <polygon points="4,7.8 12,12 12,20.5 4,16.2" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.15" />
          <polygon points="20,7.8 12,12 12,20.5 20,16.2" fill="rgba(148,163,184,0.12)" stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.15" />
        </SvgWrap>
      );
    case 'sphere':
      return (
        <SvgWrap className={className}>
          <circle cx="12" cy="12" r="8" fill={BLUE_FILL} stroke={BLUE} strokeWidth="1.3" />
          <ellipse cx="12" cy="12" rx="8" ry="3" stroke="currentColor" strokeOpacity="0.65" strokeWidth="1" />
          <ellipse cx="12" cy="12" rx="3.4" ry="8" stroke={BLUE} strokeOpacity="0.8" strokeWidth="1" />
        </SvgWrap>
      );
    case 'cylinder':
      return (
        <SvgWrap className={className}>
          <path d="M6 6.8V17.2C6 19 8.7 20.4 12 20.4C15.3 20.4 18 19 18 17.2V6.8" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.2" />
          <ellipse cx="12" cy="6.8" rx="6" ry="2.8" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.3" />
        </SvgWrap>
      );
    case 'cone':
      return (
        <SvgWrap className={className}>
          <polygon points="12,3.5 5,18.2 19,18.2" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.15" />
          <ellipse cx="12" cy="18.2" rx="7" ry="2.5" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
          <line x1="12" y1="3.5" x2="12" y2="18.2" stroke={BLUE} strokeOpacity="0.65" strokeWidth="1" />
        </SvgWrap>
      );
    case 'torus':
      return (
        <SvgWrap className={className}>
          <ellipse cx="12" cy="12" rx="8.5" ry="5.5" fill={BLUE_FILL} stroke={BLUE} strokeWidth="1.35" />
          <ellipse cx="12" cy="11.6" rx="3.5" ry="2" fill="rgba(255,255,255,0.08)" stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.2" />
        </SvgWrap>
      );
    case 'torus_knot':
      return (
        <SvgWrap className={className}>
          <path d="M7.5 12C4.5 9.2 6.8 5 10.2 7.5L13.8 16.5C17.2 19 19.5 14.8 16.5 12" stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.5" />
          <path d="M16.5 12C19.5 9.2 17.2 5 13.8 7.5L10.2 16.5C6.8 19 4.5 14.8 7.5 12" stroke={BLUE} strokeWidth="1.5" />
        </SvgWrap>
      );
    case 'capsule':
      return (
        <SvgWrap className={className}>
          <rect x="7.5" y="3.5" width="9" height="17" rx="4.5" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.2" />
          <path d="M7.5 10.5V8A4.5 4.5 0 0 1 16.5 8V10.5Z" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
        </SvgWrap>
      );
    case 'plane':
      return (
        <SvgWrap className={className}>
          <polygon points="3.5,16.5 9.5,8.5 20.5,8.5 14.5,16.5" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.3" />
          <line x1="6.5" y1="12.5" x2="17.5" y2="12.5" stroke={BLUE} strokeOpacity="0.55" strokeWidth="1" />
          <line x1="12" y1="8.5" x2="9" y2="16.5" stroke={BLUE} strokeOpacity="0.55" strokeWidth="1" />
        </SvgWrap>
      );
    case 'icosahedron':
      return (
        <SvgWrap className={className}>
          <polygon points="12,3 20,8 17.5,18 6.5,18 4,8" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.15" />
          <polygon points="12,3 17,11 7,11" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.2" />
          <path d="M7 11L6.5 18M17 11L17.5 18M7 11L12 19L17 11" stroke="currentColor" strokeOpacity="0.65" strokeWidth="1" />
        </SvgWrap>
      );
    case 'prism':
      return (
        <SvgWrap className={className}>
          <path d="M5.5 7.5V16.5L12 20L18.5 16.5V7.5" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.15" />
          <polygon points="12,3.8 18.5,7.5 12,11 5.5,7.5" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
          <line x1="12" y1="11" x2="12" y2="20" stroke="currentColor" strokeOpacity="0.7" strokeWidth="1.1" />
        </SvgWrap>
      );
    case 'star_extrude':
      return (
        <SvgWrap className={className}>
          <polygon
            points="12,3.2 14.4,8.6 20.2,9.2 15.8,13.2 17,19 12,16 7,19 8.2,13.2 3.8,9.2 9.6,8.6"
            fill={BLUE_FILL_STRONG}
            stroke={BLUE}
            strokeWidth="1.25"
          />
          <path d="M12 16V20.2M7 19L8.2 20.8M17 19L15.8 20.8" stroke="currentColor" strokeOpacity="0.65" strokeWidth="1" />
        </SvgWrap>
      );
    case 'lathe_vase':
      return (
        <SvgWrap className={className}>
          <line x1="12" y1="3" x2="12" y2="21" stroke={BLUE} strokeDasharray="2 1.8" strokeWidth="1.15" />
          <path d="M8.5 4.5H15.5L14 9C17.5 11.5 17 16 14.5 19.5H9.5C7 16 6.5 11.5 10 9Z" fill={BLUE_FILL} stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.2" />
          <ellipse cx="12" cy="4.5" rx="3.5" ry="1.2" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.15" />
        </SvgWrap>
      );
    case 'arch_column':
      return (
        <SvgWrap className={className}>
          <rect x="6" y="4" width="12" height="2.8" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.2" />
          <rect x="8.2" y="6.8" width="7.6" height="10.4" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.2" />
          <line x1="10.8" y1="6.8" x2="10.8" y2="17.2" stroke="currentColor" strokeOpacity="0.55" strokeWidth="0.9" />
          <line x1="13.2" y1="6.8" x2="13.2" y2="17.2" stroke="currentColor" strokeOpacity="0.55" strokeWidth="0.9" />
          <rect x="5.5" y="17.2" width="13" height="2.8" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.2" />
        </SvgWrap>
      );
    case 'studio_lamp':
      return (
        <SvgWrap className={className}>
          <polygon points="9,4.5 15,4.5 19,12.5 5,12.5" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
          <line x1="12" y1="12.5" x2="12" y2="19.5" stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.3" />
          <line x1="8" y1="19.5" x2="16" y2="19.5" stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.4" />
        </SvgWrap>
      );
    case 'gear_assembly':
      return (
        <SvgWrap className={className}>
          <circle cx="12" cy="12" r="5.8" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.25" />
          <path d="M12 3.2V5.8M12 18.2V20.8M3.2 12H5.8M18.2 12H20.8M5.8 5.8L7.6 7.6M16.4 16.4L18.2 18.2M18.2 5.8L16.4 7.6M7.6 16.4L5.8 18.2" stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.5" />
          <circle cx="12" cy="12" r="2.8" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.3" />
        </SvgWrap>
      );
    default:
      return <CadGrid2x2Icon className={className} />;
  }
}

// ============================================================================
// MODIFIER ICONS
// ============================================================================

export function renderModifierIcon(type: ModifierType, className = 'w-3.5 h-3.5 shrink-0') {
  switch (type) {
    case 'edit_poly':
      return <CadEditPolyIcon className={className} />;
    case 'boolean':
      return <CadBooleanIcon className={className} />;
    case 'subdivision':
      return (
        <SvgWrap className={className}>
          <path d="M4 17C4 9.5 8 5.5 12 5.5C16 5.5 20 9.5 20 17Z" fill={BLUE_FILL} stroke={BLUE} strokeWidth="1.3" />
          <path d="M12 5.5V17M7.5 8.5C9.5 11 14.5 11 16.5 8.5" stroke="currentColor" strokeOpacity="0.72" strokeWidth="1.05" />
        </SvgWrap>
      );
    case 'mirror':
      return <CadMirrorIcon className={className} />;
    case 'solidify':
      return <CadSolidifyIcon className={className} />;
    case 'array':
      return <CadArrayIcon className={className} />;
    case 'bevel':
      return (
        <SvgWrap className={className}>
          <polygon points="5,19 5,9.5 10.5,4.5 19,4.5 19,19" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.2" />
          <polygon points="5,9.5 10.5,4.5 13.5,7.5 8,12.5" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
        </SvgWrap>
      );
    case 'bend':
      return (
        <SvgWrap className={className}>
          <path d="M5 18.5C5 10.5 10.5 5 18.5 5V9.5C13 9.5 9.5 13 9.5 18.5Z" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
          <path d="M16.5 13.5C14.5 13.5 13.5 14.5 13.5 16.5" stroke="currentColor" strokeOpacity="0.75" strokeWidth="1.15" />
        </SvgWrap>
      );
    case 'twist':
      return (
        <SvgWrap className={className}>
          <rect x="7" y="4" width="10" height="16" rx="1" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.65" strokeWidth="1.05" />
          <path d="M7 6C11 7.5 13 9.5 17 11M7 11C11 12.5 13 14.5 17 16M7 16C11 17.5 13 19 17 20" stroke={BLUE} strokeWidth="1.6" />
        </SvgWrap>
      );
    case 'taper':
      return (
        <SvgWrap className={className}>
          <polygon points="8.5,4.5 15.5,4.5 19.5,19.5 4.5,19.5" fill={BLUE_FILL} stroke={BLUE} strokeWidth="1.3" />
          <line x1="7" y1="12" x2="17" y2="12" stroke="currentColor" strokeOpacity="0.65" strokeWidth="1" />
        </SvgWrap>
      );
    case 'displace':
      return (
        <SvgWrap className={className}>
          <path d="M3 13C5.5 7 8 7 10.5 13C13 19 15.5 19 18 13C19.5 9.5 20.5 10 21 12" stroke={BLUE} strokeWidth="1.6" />
          <path d="M3 17C5.5 11 8 11 10.5 17C13 21 15.5 21 18 17" stroke="currentColor" strokeOpacity="0.6" strokeWidth="1.15" />
          <line x1="10.5" y1="4.5" x2="10.5" y2="9.5" stroke={BLUE} strokeWidth="1.25" />
        </SvgWrap>
      );
    case 'wireframe':
    default:
      return (
        <SvgWrap className={className}>
          <polygon points="12,3.5 20,7.8 20,16.2 12,20.5 4,16.2 4,7.8" fill={BLUE_FILL} stroke={BLUE} strokeWidth="1.25" />
          <path d="M12 3.5V20.5M4 7.8L12 12L20 7.8M4 16.2L12 12L20 16.2" stroke="currentColor" strokeOpacity="0.72" strokeWidth="1.05" />
        </SvgWrap>
      );
  }
}

// ============================================================================
// GENERAL 3D WORKFLOW & TOOLBAR ICONS (Unified CAD Duotone Style)
// ============================================================================

export const CadInsetIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="1" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.2" />
    <rect x="7.5" y="7.5" width="9" height="9" rx="0.5" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.3" />
    <path d="M3.5 3.5L7.5 7.5M20.5 3.5L16.5 7.5M3.5 20.5L7.5 16.5M20.5 20.5L16.5 16.5" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1" />
  </SvgWrap>
);

export const CadLoopCutIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <rect x="4" y="4.5" width="16" height="15" rx="1" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.2" />
    <line x1="12" y1="3" x2="12" y2="21" stroke={BLUE} strokeWidth="1.7" strokeDasharray="2.5 1.8" />
    <circle cx="12" cy="4.5" r="1.4" fill={BLUE} />
    <circle cx="12" cy="19.5" r="1.4" fill={BLUE} />
  </SvgWrap>
);

export const CadBevelIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <polygon points="5,19 5,9.5 10.5,4.5 19,4.5 19,19" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.2" />
    <polygon points="5,9.5 10.5,4.5 13.5,7.5 8,12.5" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
  </SvgWrap>
);

export const CadWeldIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <path d="M5 6L12 12L19 6M5 18L12 12L19 18" stroke="currentColor" strokeOpacity="0.78" strokeWidth="1.25" />
    <circle cx="5" cy="6" r="1.5" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.1" />
    <circle cx="19" cy="6" r="1.5" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.1" />
    <circle cx="5" cy="18" r="1.5" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.1" />
    <circle cx="19" cy="18" r="1.5" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.1" />
    <circle cx="12" cy="12" r="2.8" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.4" />
  </SvgWrap>
);

export const CadVertexIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <polygon points="12,4 20,8 20,16 12,20 4,16 4,8" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.75" strokeWidth="1.15" />
    <circle cx="12" cy="12" r="3" fill={BLUE} stroke="white" strokeWidth="0.7" />
  </SvgWrap>
);

export const CadEdgeIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <polygon points="12,4 20,8 20,16 12,20 4,16 4,8" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.65" strokeWidth="1.05" />
    <line x1="12" y1="12" x2="20" y2="8" stroke={BLUE} strokeWidth="2.4" />
    <circle cx="12" cy="12" r="1.8" fill={BLUE} />
    <circle cx="20" cy="8" r="1.8" fill={BLUE} />
  </SvgWrap>
);

export const CadFaceIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <polygon points="12,3.5 20,7.8 12,12 4,7.8" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.35" />
    <polygon points="4,7.8 12,12 12,20.5 4,16.2" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.72" strokeWidth="1.1" />
    <polygon points="20,7.8 12,12 12,20.5 20,16.2" fill="rgba(148,163,184,0.12)" stroke="currentColor" strokeOpacity="0.72" strokeWidth="1.1" />
  </SvgWrap>
);

export const CadObjectIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <polygon points="12,3.5 20,7.8 12,12 4,7.8" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
    <polygon points="4,7.8 12,12 12,20.5 4,16.2" fill={BLUE_FILL} stroke={BLUE} strokeWidth="1.2" />
    <polygon points="20,7.8 12,12 12,20.5 20,16.2" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.2" />
  </SvgWrap>
);

export const CadSelectIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <polygon points="6,3.5 18.5,11.8 12.2,13.2 9.4,19.5" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.3" />
    <line x1="12.2" y1="13.2" x2="16.5" y2="18.2" stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.5" />
  </SvgWrap>
);

export const CadScaleIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <rect x="4" y="11" width="8.5" height="9" rx="0.6" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.2" />
    <rect x="4" y="4" width="16" height="16" rx="0.8" fill="none" stroke={BLUE} strokeDasharray="2.2 1.8" strokeWidth="1.25" />
    <path d="M13 11L19 5M15 5H19V9" stroke={BLUE} strokeWidth="1.65" />
  </SvgWrap>
);

export const CadSnapIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <path d="M6 10.5V13.5A6 6 0 0 0 18 13.5V10.5" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.82" strokeWidth="2.8" />
    <rect x="4.5" y="5" width="3.6" height="4.8" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.2" />
    <rect x="15.9" y="5" width="3.6" height="4.8" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.2" />
  </SvgWrap>
);

export const CadFloorIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <rect x="7.5" y="4" width="9" height="8" rx="0.6" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
    <path d="M12 12V16.5M9.6 14.3L12 16.8L14.4 14.3" stroke={BLUE} strokeWidth="1.5" />
    <line x1="3" y1="19.5" x2="21" y2="19.5" stroke="currentColor" strokeOpacity="0.85" strokeWidth="1.5" />
  </SvgWrap>
);

export const CadCloneIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <rect x="4" y="4" width="10.5" height="10.5" rx="0.8" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.2" />
    <rect x="9.5" y="9.5" width="10.5" height="10.5" rx="0.8" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.3" />
  </SvgWrap>
);

export const CadInstanceIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <rect x="3" y="7" width="7.2" height="10" rx="0.8" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.2" />
    <rect x="13.8" y="7" width="7.2" height="10" rx="0.8" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
    <path d="M8.5 12H15.5" stroke={BLUE} strokeWidth="1.8" />
  </SvgWrap>
);

export const CadGroupIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <rect x="3" y="3" width="18" height="18" rx="1.2" fill="none" stroke={BLUE} strokeDasharray="2.5 1.8" strokeWidth="1.25" />
    <rect x="6" y="6" width="5.5" height="5.5" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.1" />
    <rect x="12.5" y="12.5" width="5.5" height="5.5" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.2" />
  </SvgWrap>
);

export const CadDeleteIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <path d="M5 7H19M9 7V4.5H15V7" stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.3" />
    <polygon points="7,7 17,7 16,20 8,20" fill="rgba(239,68,68,0.18)" stroke="#dc2626" strokeWidth="1.25" />
    <line x1="10.2" y1="10.5" x2="10.2" y2="16.5" stroke="#dc2626" strokeWidth="1.15" />
    <line x1="13.8" y1="10.5" x2="13.8" y2="16.5" stroke="#dc2626" strokeWidth="1.15" />
  </SvgWrap>
);

export const CadSpaceIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <circle cx="12" cy="12" r="8" fill={BLUE_FILL} stroke={BLUE} strokeWidth="1.25" />
    <ellipse cx="12" cy="12" rx="8" ry="3.2" stroke="currentColor" strokeOpacity="0.7" strokeWidth="1" />
    <line x1="12" y1="4" x2="12" y2="20" stroke={BLUE} strokeWidth="1.1" />
  </SvgWrap>
);

export const CadBakeIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <polygon points="12,3.5 19.5,7.5 19.5,16.5 12,20.5 4.5,16.5 4.5,7.5" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.75" strokeWidth="1.15" />
    <path d="M8 12.2L11 15.2L16.5 9.2" stroke={BLUE} strokeWidth="2.1" />
  </SvgWrap>
);

export const CadStackIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <polygon points="12,13 20,16.5 12,20 4,16.5" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.78" strokeWidth="1.15" />
    <polygon points="12,8.5 20,12 12,15.5 4,12" fill={BLUE_FILL} stroke={BLUE} strokeWidth="1.2" />
    <polygon points="12,4 20,7.5 12,11 4,7.5" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.3" />
  </SvgWrap>
);

export const CadCameraIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <rect x="3" y="7" width="12.5" height="10" rx="1.2" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.25" />
    <polygon points="15.5,10 21,6.8 21,17.2 15.5,14" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
    <circle cx="9.2" cy="12" r="2.6" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
  </SvgWrap>
);

export const CadLightIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <circle cx="12" cy="12" r="4.2" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.3" />
    <path d="M12 3V5.5M12 18.5V21M3 12H5.5M18.5 12H21M5.6 5.6L7.4 7.4M16.6 16.6L18.4 18.4M18.4 5.6L16.6 7.4M7.4 16.6L5.6 18.4" stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.3" />
  </SvgWrap>
);

export const CadGridIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="0.8" fill={BLUE_FILL} stroke={BLUE} strokeWidth="1.25" />
    <path d="M9.2 3.5V20.5M14.8 3.5V20.5M3.5 9.2H20.5M3.5 14.8H20.5" stroke="currentColor" strokeOpacity="0.65" strokeWidth="1" />
  </SvgWrap>
);

export const CadBBoxIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <rect x="4" y="4" width="16" height="16" rx="0.8" fill={GRAY_FILL} stroke="currentColor" strokeDasharray="2.5 1.8" strokeOpacity="0.78" strokeWidth="1.2" />
    <rect x="2.8" y="2.8" width="3" height="3" fill={BLUE} />
    <rect x="18.2" y="2.8" width="3" height="3" fill={BLUE} />
    <rect x="2.8" y="18.2" width="3" height="3" fill={BLUE} />
    <rect x="18.2" y="18.2" width="3" height="3" fill={BLUE} />
  </SvgWrap>
);

export const CadEyeIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <path d="M2.5 12C5 7.5 8.5 5.5 12 5.5C15.5 5.5 19 7.5 21.5 12C19 16.5 15.5 18.5 12 18.5C8.5 18.5 5 16.5 2.5 12Z" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.25" />
    <circle cx="12" cy="12" r="3.4" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.35" />
  </SvgWrap>
);

export const CadRulerIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <rect x="2.5" y="8" width="19" height="8" rx="0.8" fill={BLUE_FILL} stroke={BLUE} strokeWidth="1.25" />
    <path d="M6.5 8V12M10 8V10.8M13.5 8V12M17 8V10.8" stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.15" />
  </SvgWrap>
);

export const CadFocusIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <path d="M4 8.5V4H8.5M15.5 4H20V8.5M20 15.5V20H15.5M8.5 20H4V15.5" stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.4" />
    <rect x="9" y="9" width="6" height="6" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
  </SvgWrap>
);

export const CadHomeIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <polygon points="12,3.5 20.5,10.5 18,10.5 18,20 6,20 6,10.5 3.5,10.5" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.2" />
    <rect x="9.8" y="13.5" width="4.4" height="6.5" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.2" />
  </SvgWrap>
);

export const CadOutlinerIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <rect x="3.5" y="3.5" width="5.5" height="5.5" rx="0.6" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
    <path d="M6.2 9V17.5H10.5M6.2 12.5H10.5" stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.2" />
    <rect x="10.8" y="10" width="9.5" height="4.8" rx="0.6" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.15" />
    <rect x="10.8" y="16" width="9.5" height="4.5" rx="0.6" fill={BLUE_FILL} stroke={BLUE} strokeWidth="1.15" />
  </SvgWrap>
);

export const CadInspectorIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <rect x="3" y="4" width="18" height="16" rx="1" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.2" />
    <rect x="14" y="4" width="7" height="16" rx="0.8" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
  </SvgWrap>
);

export const CadImportIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <path d="M4 15.5V19.5H20V15.5" stroke="currentColor" strokeOpacity="0.85" strokeWidth="1.4" />
    <path d="M12 4V14.5M8.5 11.2L12 14.8L15.5 11.2" stroke={BLUE} strokeWidth="1.8" />
  </SvgWrap>
);

export const CadExportIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <path d="M4 15.5V19.5H20V15.5" stroke="currentColor" strokeOpacity="0.85" strokeWidth="1.4" />
    <path d="M12 14.5V4M8.5 7.5L12 3.8L15.5 7.5" stroke={BLUE} strokeWidth="1.8" />
  </SvgWrap>
);

export const CadSettingsIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <path d="M4 7H20M4 12H20M4 17H20" stroke="currentColor" strokeOpacity="0.78" strokeWidth="1.3" />
    <circle cx="9" cy="7" r="2.2" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
    <circle cx="15" cy="12" r="2.2" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
    <circle cx="10.5" cy="17" r="2.2" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
  </SvgWrap>
);

export const CadPivotIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <circle cx="12" cy="12" r="6.5" fill={BLUE_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.2" />
    <path d="M12 3V7M12 17V21M3 12H7M17 12H21" stroke={BLUE} strokeWidth="1.4" />
    <circle cx="12" cy="12" r="2" fill={BLUE} />
  </SvgWrap>
);

export const CadPivotBottomIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <rect x="7" y="4.5" width="10" height="10" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.2" />
    <line x1="3.5" y1="18.5" x2="20.5" y2="18.5" stroke="currentColor" strokeOpacity="0.85" strokeWidth="1.4" />
    <circle cx="12" cy="18.5" r="2.6" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.3" />
  </SvgWrap>
);

export const CadCursor3DIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <circle cx="12" cy="12" r="6" fill="none" stroke={BLUE} strokeDasharray="2.5 2" strokeWidth="1.4" />
    <path d="M12 3V21M3 12H21" stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.2" />
    <circle cx="12" cy="12" r="2" fill={BLUE} />
  </SvgWrap>
);

export const CadMaterialIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <circle cx="12" cy="12" r="8" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.3" />
    <path d="M8.5 8.5A5 5 0 0 1 13.5 7" stroke="white" strokeWidth="1.8" strokeOpacity="0.9" />
    <ellipse cx="12" cy="15.5" rx="5.5" ry="2" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.4" strokeWidth="0.9" />
  </SvgWrap>
);

export const CadUndoIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <path d="M8.5 7L4 11L8.5 15" stroke={BLUE} strokeWidth="1.7" />
    <path d="M4.5 11H14.5A5 5 0 0 1 19.5 16V18" stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.4" />
  </SvgWrap>
);

export const CadRedoIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <path d="M15.5 7L20 11L15.5 15" stroke={BLUE} strokeWidth="1.7" />
    <path d="M19.5 11H9.5A5 5 0 0 0 4.5 16V18" stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.4" />
  </SvgWrap>
);

// ============================================================================
// Convertible 2D→3D Shapes & Fixed Property Docker Icons (CAD Duotone Style)
// ============================================================================

export const CadLineShapeIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <path d="M5 18L19 6" stroke={BLUE} strokeWidth="2.1" />
    <circle cx="5" cy="18" r="2.2" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
    <circle cx="19" cy="6" r="2.2" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.25" />
  </SvgWrap>
);

export const CadRectShapeIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <rect x="4" y="6" width="16" height="12" rx="1.6" fill={BLUE_FILL} stroke={BLUE} strokeWidth="1.4" />
    <rect x="2.6" y="4.6" width="2.8" height="2.8" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1" />
    <rect x="18.6" y="16.6" width="2.8" height="2.8" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.82" strokeWidth="1" />
  </SvgWrap>
);

export const CadCircleShapeIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <circle cx="12" cy="12" r="7.5" fill={BLUE_FILL} stroke={BLUE} strokeWidth="1.4" />
    <circle cx="12" cy="12" r="1.6" fill={BLUE} />
    <line x1="12" y1="12" x2="19.5" y2="12" stroke="currentColor" strokeOpacity="0.72" strokeDasharray="2 1.5" strokeWidth="1.1" />
  </SvgWrap>
);

export const CadEllipseShapeIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <ellipse cx="12" cy="12" rx="8.8" ry="5.6" fill={BLUE_FILL} stroke={BLUE} strokeWidth="1.4" />
    <line x1="3.2" y1="12" x2="20.8" y2="12" stroke="currentColor" strokeOpacity="0.58" strokeDasharray="2 1.5" strokeWidth="1" />
    <circle cx="12" cy="12" r="1.5" fill={BLUE} />
  </SvgWrap>
);

export const CadPolygonShapeIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <polygon points="12,3.5 19.5,7.8 19.5,16.2 12,20.5 4.5,16.2 4.5,7.8" fill={BLUE_FILL} stroke={BLUE} strokeWidth="1.4" />
    <circle cx="12" cy="3.5" r="1.4" fill="currentColor" fillOpacity="0.75" />
    <circle cx="19.5" cy="16.2" r="1.4" fill={BLUE} />
  </SvgWrap>
);

export const CadStarShapeIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <polygon
      points="12,3.2 14.6,8.8 20.6,9.4 16.1,13.6 17.4,19.6 12,16.5 6.6,19.6 7.9,13.6 3.4,9.4 9.4,8.8"
      fill={BLUE_FILL_STRONG}
      stroke={BLUE}
      strokeWidth="1.35"
    />
  </SvgWrap>
);

export const CadRingShapeIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <circle cx="12" cy="12" r="7.8" fill={BLUE_FILL} stroke={BLUE} strokeWidth="1.4" />
    <circle cx="12" cy="12" r="3.8" fill="none" stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.35" />
  </SvgWrap>
);

export const CadArcShapeIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <path
      d="M5 17A9 9 0 0 1 19 17L15.6 15A5 5 0 0 0 8.4 15Z"
      fill={BLUE_FILL_STRONG}
      stroke={BLUE}
      strokeWidth="1.35"
    />
    <line x1="5" y1="17" x2="19" y2="17" stroke="currentColor" strokeOpacity="0.45" strokeDasharray="2 1.8" strokeWidth="1" />
  </SvgWrap>
);

export const CadArrowShapeIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <polygon
      points="3.5,9.5 13,9.5 13,5.5 20.5,12 13,18.5 13,14.5 3.5,14.5"
      fill={BLUE_FILL_STRONG}
      stroke={BLUE}
      strokeWidth="1.35"
    />
  </SvgWrap>
);

export const CadTextShapeIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <rect x="3" y="4" width="18" height="16" rx="1.2" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.45" strokeWidth="1" />
    <path d="M6.5 7.5H17.5M12 7.5V17.5M9.5 17.5H14.5" stroke={BLUE} strokeWidth="2.1" />
  </SvgWrap>
);

export const CadConvertTo3DIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <polygon points="12,13.5 19.5,17 12,20.5 4.5,17" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.2" />
    <polygon points="12,3.5 19.5,7 19.5,13 12,16.5 4.5,13 4.5,7" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.3" />
    <path d="M12 3.5V16.5M4.5 7L12 10.5L19.5 7" stroke={BLUE} strokeWidth="1.15" />
    <path d="M12 16.5V11.2M9.8 13.4L12 11.2L14.2 13.4" stroke={BLUE} strokeWidth="1.5" />
  </SvgWrap>
);

export const CadBackTo2DIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <polygon points="12,12 19.5,15.5 12,19 4.5,15.5" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.35" />
    <path d="M12 4.5V11.5M9.2 8.8L12 11.8L14.8 8.8" stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.6" />
  </SvgWrap>
);

export const CadPropertiesIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <rect x="3" y="3.5" width="18" height="17" rx="1.2" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.78" strokeWidth="1.2" />
    <rect x="12.5" y="3.5" width="8.5" height="17" rx="1" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
    <path d="M14.5 8H19M14.5 12H19M14.5 16H17.8" stroke={BLUE} strokeWidth="1.3" />
  </SvgWrap>
);

export function renderConvertibleShapeIcon(kind: string, className = 'w-4 h-4 shrink-0') {
  switch (kind) {
    case 'line':
      return <CadLineShapeIcon className={className} />;
    case 'rectangle':
      return <CadRectShapeIcon className={className} />;
    case 'circle':
      return <CadCircleShapeIcon className={className} />;
    case 'ellipse':
      return <CadEllipseShapeIcon className={className} />;
    case 'polygon':
      return <CadPolygonShapeIcon className={className} />;
    case 'star':
      return <CadStarShapeIcon className={className} />;
    case 'ring':
      return <CadRingShapeIcon className={className} />;
    case 'arc':
      return <CadArcShapeIcon className={className} />;
    case 'arrow':
      return <CadArrowShapeIcon className={className} />;
    case 'text':
      return <CadTextShapeIcon className={className} />;
    default:
      return <CadRectShapeIcon className={className} />;
  }
}

// ============================================================================
// Edit Poly Sub-Object & Edged Faces (F4) Icons (CAD Duotone Style)
// ============================================================================

export const CadEditPolyIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <polygon points="12,3 20,7.2 20,16.8 12,21 4,16.8 4,7.2" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.2" />
    <polygon points="12,3 20,7.2 12,11.5 4,7.2" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
    <path d="M12 11.5V21" stroke={BLUE} strokeWidth="1.2" />
    <circle cx="12" cy="11.5" r="1.8" fill={BLUE} />
    <circle cx="20" cy="7.2" r="1.5" fill={BLUE} />
    <circle cx="4" cy="7.2" r="1.5" fill={BLUE} />
  </SvgWrap>
);

export const CadBorderIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <rect x="4" y="4" width="16" height="16" rx="1" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.45" strokeWidth="1" />
    <rect x="7.5" y="7.5" width="9" height="9" fill="none" stroke="#e11d48" strokeWidth="1.85" strokeDasharray="3 1.4" />
    <circle cx="7.5" cy="7.5" r="1.3" fill="#e11d48" />
    <circle cx="16.5" cy="16.5" r="1.3" fill="#e11d48" />
  </SvgWrap>
);

export const CadElementIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <polygon points="8,4 14,7 14,13 8,16 2,13 2,7" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.25" />
    <polygon points="16.5,9.5 22,12 22,17.5 16.5,20 11,17.5 11,12" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.2" />
  </SvgWrap>
);

export const CadEdgedFacesIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <polygon points="12,3.5 20,7.5 20,16.5 12,20.5 4,16.5 4,7.5" fill={BLUE_FILL_STRONG} stroke="currentColor" strokeOpacity="0.9" strokeWidth="1.25" />
    <path d="M12 3.5V20.5M4 7.5L12 11.5L20 7.5M4 16.5L20 7.5M4 7.5L20 16.5" stroke={BLUE} strokeWidth="0.95" />
  </SvgWrap>
);

export const CadCapBorderIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <polygon points="12,4.5 19.5,9 19.5,15 12,19.5 4.5,15 4.5,9" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.5" />
    <path d="M12 12L12 4.5M12 12L19.5 9M12 12L19.5 15M12 12L12 19.5M12 12L4.5 15M12 12L4.5 9" stroke="currentColor" strokeOpacity="0.5" strokeWidth="0.9" />
  </SvgWrap>
);

export const CadFlipNormalsIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <polygon points="4,13 12,9.5 20,13 12,16.5" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.2" />
    <path d="M12 9.5V3.5M9.5 6L12 3.2L14.5 6" stroke={BLUE} strokeWidth="1.6" />
    <path d="M12 16.5V20.8M9.8 18.8L12 21L14.2 18.8" stroke="currentColor" strokeOpacity="0.72" strokeWidth="1.35" />
  </SvgWrap>
);

export const CadDetachIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <rect x="3" y="9" width="9" height="9" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.82" strokeWidth="1.2" />
    <rect x="12" y="3.5" width="9" height="9" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.3" />
    <path d="M9 12L14.5 6.5" stroke={BLUE} strokeWidth="1.5" strokeDasharray="2 1.2" />
  </SvgWrap>
);

export const CadBreakIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <circle cx="8" cy="12" r="2.8" fill={BLUE_FILL_STRONG} stroke={BLUE} strokeWidth="1.3" />
    <circle cx="16" cy="12" r="2.8" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.85" strokeWidth="1.3" />
    <path d="M4 12H5.2M18.8 12H20M12 6V18" stroke={BLUE} strokeWidth="1.1" strokeDasharray="2 1.5" />
  </SvgWrap>
);

export const CadShapeFromEdgeIcon: React.FC<IconProps> = ({ className }) => (
  <SvgWrap className={className}>
    <polygon points="4,16 11,11 19,15 12,20" fill={GRAY_FILL} stroke="currentColor" strokeOpacity="0.65" strokeWidth="1.1" />
    <path d="M4 12L11 7L19 11" stroke={BLUE} strokeWidth="2.1" />
    <circle cx="4" cy="12" r="1.6" fill={BLUE} />
    <circle cx="11" cy="7" r="1.6" fill={BLUE} />
    <circle cx="19" cy="11" r="1.6" fill={BLUE} />
  </SvgWrap>
);


