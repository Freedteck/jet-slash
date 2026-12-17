import React from 'react';
import { getSectorConfig, type SectorId } from '../state/ArcadeStore';

interface SectorBadgeProps {
  sector: SectorId;
  className?: string;
}

export const SectorBadge: React.FC<SectorBadgeProps> = ({ sector, className = '' }) => {
  const cfg = getSectorConfig(sector);
  const mod = `sector-badge sector-badge--${cfg.id.toLowerCase()}`;
  return (
    <span
      className={className ? `${mod} ${className}` : mod}
      title={`Sector ${cfg.indexLabel}: ${cfg.name}`}
    >
      {cfg.shortBadge}
    </span>
  );
};
