export function WorkspaceAvatar({ name }: { name: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]?.toUpperCase()).join("");
  return <span className="avatar" aria-hidden="true">{initials}</span>;
}
