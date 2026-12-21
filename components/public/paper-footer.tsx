/** The quiet sign-off under every page a client opens: who it was prepared for, and who we are. */
export function PaperFooter({ preparedFor }: { preparedFor?: string | null }) {
  return (
    <footer className="paper-footer mt-16 flex flex-wrap justify-between gap-x-6 gap-y-2 border-t border-line pt-6">
      <span>{preparedFor ? `Prepared for ${preparedFor}` : "\u00a0"}</span>
      <span>Websites for businesses on the Costa del Sol</span>
    </footer>
  );
}
