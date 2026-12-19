'use client';

import { PROJECT_STATUSES, type ProjectStatus } from '@tracker/shared';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Button, EmptyState, ErrorNote, PageHeader, Select, Spinner } from '@/components/ui';
import { NewProjectSheet } from '@/features/projects/new-project-sheet';
import { ProjectCard } from '@/features/projects/project-card';
import { errorMessage } from '@/lib/api';
import { useCan } from '@/lib/auth';
import { PROJECT_STATUS_LABEL } from '@/lib/format';
import { useProjects, useTeams } from '@/lib/hooks';

export default function ProjectsPage() {
  const { manage } = useCan();
  const [status, setStatus] = useState<ProjectStatus | ''>('');
  const [teamId, setTeamId] = useState('');
  const [creating, setCreating] = useState(false);
  const { data: teams } = useTeams();
  const { data, isLoading, error } = useProjects({ status, teamId });

  return (
    <>
      <PageHeader
        title="Projects"
        subtitle="Progress and health are calculated from the activities in each project."
        actions={manage && <Button onClick={() => setCreating(true)}><Plus size={16} /> New project</Button>}
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:max-w-md">
        <Select value={status} onChange={(e) => setStatus(e.target.value as ProjectStatus | '')} aria-label="Filter by status">
          <option value="">All statuses</option>
          {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{PROJECT_STATUS_LABEL[s]}</option>)}
        </Select>
        <Select value={teamId} onChange={(e) => setTeamId(e.target.value)} aria-label="Filter by team">
          <option value="">All teams</option>
          {teams?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </Select>
      </div>

      {isLoading && <Spinner />}
      {error && <ErrorNote message={errorMessage(error)} />}
      {data && data.length === 0 && <EmptyState title="No projects match" hint={manage ? 'Create the first project to start tracking.' : 'Ask a manager to create a project.'} />}
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">{data?.map((p) => <ProjectCard key={p.id} project={p} />)}</div>
      {creating && <NewProjectSheet onClose={() => setCreating(false)} />}
    </>
  );
}
