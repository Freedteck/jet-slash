import React from 'react';

interface PartnerLogosProps {
  className?: string;
}

export const PartnerLogos: React.FC<PartnerLogosProps> = ({ className = '' }) => {
  return (
    <div className={`partner-logos ${className}`.trim()} aria-label="Cloud9 and JetBrains">
      <img src="/logos/cloud9.svg" alt="Cloud9" className="partner-logo partner-logo--c9" />
      <span className="partner-logo-sep" aria-hidden="true">
        &times;
      </span>
      <img src="/logos/jetbrains.svg" alt="JetBrains" className="partner-logo partner-logo--jb" />
    </div>
  );
};
