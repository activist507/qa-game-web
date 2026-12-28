import { useEffect, useState } from 'react';
import { Backdrop } from './Backdrop';

/** Blank for a moment, then says what is going on: a sleeping server can take up to a minute to answer. */
export function Loading() {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setSlow(true), 2000);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <>
      <Backdrop />
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center px-4 text-center" role="status">
        {slow && (
          <>
            <p className="text-xl font-semibold">Getting your game ready</p>
            <p className="mt-2 text-mute">The server is waking up. This can take up to a minute.</p>
          </>
        )}
      </main>
    </>
  );
}
