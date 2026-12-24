import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/contexts/AuthContext';
import { ApiError } from '@/services/apiClient';
import { siapkanInstalasi } from '@/lib/instalApp';
import { pasangMuatUlangOtomatis } from '@/lib/muatUlang';
import { PenangkapGalat } from '@/components/shared/PenangkapGalat';
import App from './App';
import './index.css';

siapkanInstalasi(); // sebelum render: tawaran instal dari browser bisa datang sangat awal
pasangMuatUlangOtomatis();

const NO_RETRY = new Set(['FORBIDDEN', 'SESSION_EXPIRED', 'UNAUTHENTICATED', 'PASSWORD_CHANGE_REQUIRED', 'VALIDATION_ERROR', 'NOT_FOUND', 'ACTION_NOT_FOUND']);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Apps Script lambat (3–10 detik); data dianggap segar 60 detik untuk mengurangi panggilan ulang.
      staleTime: 60_000,
      refetchOnWindowFocus: false,
      retry: (count, err) => !(err instanceof ApiError && NO_RETRY.has(err.code)) && count < 1,
    },
    mutations: { retry: false },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PenangkapGalat>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </QueryClientProvider>
    </PenangkapGalat>
  </StrictMode>,
);
