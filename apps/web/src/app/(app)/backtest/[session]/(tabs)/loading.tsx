/** A tab's body while it loads; the session's header and tabs stay (the layout). */
export default function SessionTabLoading() {
  return (
    <div aria-busy className="card-surface h-[520px]">
      <span className="sr-only">Loading</span>
    </div>
  );
}
