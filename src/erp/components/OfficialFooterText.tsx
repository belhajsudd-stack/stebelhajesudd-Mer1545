import React from 'react';
import {
  EffectiveCompanyInfo,
  formatOfficialFooterThreeLines,
} from '../utils/companyInfo';

function renderLineWithExactBold(
  line: string,
  boldTokens: string[]
): React.ReactNode {
  const tokens = boldTokens
    .filter((t) => t.trim().length > 0)
    .sort((a, b) => b.length - a.length);
  if (tokens.length === 0) return line;

  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'g');
  const parts = line.split(regex);
  const tokenSet = new Set(tokens);

  return parts.map((part, idx) =>
    tokenSet.has(part) ? (
      <strong key={idx} className="font-bold text-[#0B3D91]">
        {part}
      </strong>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

interface OfficialFooterTextProps {
  info: EffectiveCompanyInfo;
}

export const OfficialFooterText: React.FC<OfficialFooterTextProps> = ({ info }) => {
  const [line1, line2, line3] = formatOfficialFooterThreeLines(info);
  const emailUpper = (info.email || 'BELHAJSUDD@GMAIL.COM').trim().toUpperCase();
  const patente = (info.patente || '48706426').trim();

  const boldTokens = [
    'TILILA',
    'N°1207',
    'Rib',
    'Bank Of Africa',
    '48706426',
    patente,
    'Ice:',
    'Tel:',
    'Email:',
    'BELHAJSUDD@GMAIL.COM',
    emailUpper,
  ];

  return (
    <p className="mx-auto my-0 block w-full max-w-full text-center font-normal text-[#0B3D91] font-[Arial,Helvetica,sans-serif] tracking-[-0.015em]">
      <span className="inline-block whitespace-nowrap">
        {renderLineWithExactBold(line1, boldTokens)}
      </span>
      <br />
      <span className="inline-block whitespace-nowrap">
        {renderLineWithExactBold(line2, boldTokens)}
      </span>
      <br />
      <span className="inline-block whitespace-nowrap">
        {renderLineWithExactBold(line3, boldTokens)}
      </span>
    </p>
  );
};
