import { GooeySelector } from '../ui/GooeySelector';
import '../../styles/home-controls.css';

export const RANKING_PERIODS = ['Semanal', 'Mensual', 'Histórico'] as const;
export type RankingPeriod = typeof RANKING_PERIODS[number];

interface RankingPeriodFilterProps {
  value: RankingPeriod;
  onChange: (period: RankingPeriod) => void;
}

export function RankingPeriodFilter({ value, onChange }: RankingPeriodFilterProps) {
  return (
    <div className="home-ranking-periods" role="group" aria-label="Periodo del ranking">
      <GooeySelector
        activeIndex={RANKING_PERIODS.indexOf(value)}
        color="#FF008C"
        activeLabelColor="#FFFFFF"
        cornerRadius={8}
      />
      {RANKING_PERIODS.map((period) => (
        <button
          key={period}
          type="button"
          aria-pressed={value === period}
          onClick={() => onChange(period)}
        >
          {period}
        </button>
      ))}
    </div>
  );
}
