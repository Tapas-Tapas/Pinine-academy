'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import apiClient from '@/lib/apiClient';
import { ApiExam } from '@/lib/pinene';
import { ExamForm } from '@/components/pa/ExamForm';
import { Spinner } from '@/components/pa/Section';

export default function EditExamPage() {
  const { id } = useParams<{ id: string }>();
  const [exam, setExam] = useState<ApiExam | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    apiClient
      .get(`/admin/exams/${id}`)
      .then((r) => setExam(r.data))
      .catch(() => setError(true));
  }, [id]);

  useEffect(() => {
    if (exam && location.hash === '#questions') document.getElementById('questions')?.scrollIntoView();
  }, [exam]);

  if (error) return <p className="px-8 py-16 text-center text-h5-muted">Couldn&apos;t load this exam. It may have been deleted.</p>;
  if (!exam) return <div className="grid place-items-center py-24"><Spinner /></div>;
  return <ExamForm key={exam.id} exam={exam} />;
}
