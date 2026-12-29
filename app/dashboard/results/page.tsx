'use client';

import { ClipboardCheck, Percent, TrendingUp, Trophy } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { useMyAttempts } from '@/lib/data';
import { DashBody, DashHeader, HistoryTable, Panel, StatTile, TrendBars, attemptStats } from '@/components/pa/dash';
import { Spinner } from '@/components/pa/Section';

export default function ResultsHistoryPage() {
  const { isAuthenticated } = useAuth();
  const { items: attempts, loading } = useMyAttempts(isAuthenticated);
  const st = attemptStats(attempts);

  return (
    <>
      <DashHeader title="My results" sub="Every test you took, with marks, accuracy and rank." />
      <DashBody>
        <div className="grid grid-cols-2 gap-3 md:gap-3.5 xl:grid-cols-4 xl:gap-[22px]">
          <StatTile tone="blue" icon={ClipboardCheck} label="Tests taken" value={st.taken} />
          <StatTile tone="teal" icon={Percent} label="Average marks" value={st.avg != null ? `${st.avg}%` : '—'} />
          <StatTile tone="mustard" icon={Trophy} label="Best rank" value={st.best ?? '—'} sub={st.bestExam} />
          <StatTile tone="rose" icon={TrendingUp}
            label="Last test vs first"
            value={st.trend.length > 1 ? `${st.trend[st.trend.length - 1] - st.trend[0] >= 0 ? '+' : ''}${st.trend[st.trend.length - 1] - st.trend[0]}%` : '—'}
            sub={st.trend.length > 1 ? 'change in score' : undefined}
          />
        </div>
        <Panel title="My marks">
          <TrendBars values={st.trend} labels={st.trendLabels} />
        </Panel>
        <Panel title="All results">{loading ? <div className="grid place-items-center py-10"><Spinner /></div> : <HistoryTable rows={attempts} />}</Panel>
      </DashBody>
    </>
  );
}
