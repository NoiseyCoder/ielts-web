import { Toaster } from 'sonner';

export { toast } from 'sonner';

export function ToastHost() {
  return (
    <Toaster
      position="top-center"
      closeButton
      toastOptions={{
        style: {
          background: '#FFFCF6',
          color: '#1C1B18',
          border: '1px solid #DED4C4',
          borderRadius: '14px',
          fontFamily: 'Manrope, sans-serif',
          fontSize: '13px',
        },
      }}
    />
  );
}
