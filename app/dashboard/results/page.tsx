'use client';

import { useAuth } from '@/lib/AuthContext';
import { useMyAttempts } from '@/lib/data';
import { DashHeader, HistoryTable, Panel, StatTile, TrendBars, attemptStats } from '@/components/pa/dash';
import { Spinner } from '@/components/pa/Section';

export default function ResultsHistoryPage() {
  const { isAuthenticated } = useAuth();
  const { items: attempts, loading } = useMyAttempts(isAuthenticated);
  const st = attemptStats(attempts);

  return (
    <>
      <DashHeader title="Results & history" sub="Every attempt with its score, accuracy and rank." />
      <div className="space-y-4 px-4 pt-6 md:px-8">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label="Tests attempted" value={st.taken} />
          <StatTile label="Average score" value={st.avg != null ? `${st.avg}%` : '—'} />
          <StatTile label="Best rank" value={st.best != null ? `#${st.best}` : '—'} sub={st.bestExam} />
          <StatTile
            label="Last vs first"
            value={st.trend.length > 1 ? `${st.trend[st.trend.length - 1] - st.trend[0] >= 0 ? '+' : ''}${st.trend[st.trend.length - 1] - st.trend[0]}%` : '—'}
            sub={st.trend.length > 1 ? 'change in score' : undefined}
          />
        </div>
        <Panel title="Score trend">
          <TrendBars values={st.trend} labels={st.trendLabels} />
        </Panel>
        <Panel title="All attempts">{loading ? <div className="grid place-items-center py-10"><Spinner /></div> : <HistoryTable rows={attempts} />}</Panel>
      </div>
    </>
  );
}
