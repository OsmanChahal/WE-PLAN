import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { FeedbackProvider } from '../../src/components/feedback';
import { startI18n } from '../../src/i18n';
import type { Language } from '../../src/lib/dates';

export const languages: Language[] = ['en', 'ar'];

export function show(content: ReactNode, language: Language = 'en') {
  startI18n(language);
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <FeedbackProvider>{content}</FeedbackProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
