import { agentColor } from "../office3d/bridge";
/** An agent's square: the same colour as its shirt in the office. */
export const Avatar = ({ id, name, size = 32, dim }: { id: string; name: string; size?: number; dim?: boolean }) => (
  <span className="avatar" aria-hidden style={{ width: size, height: size, fontSize: size * 0.42, background: agentColor(id), filter: dim ? "grayscale(0.8) brightness(0.7)" : undefined }}>{name.trim().charAt(0).toLocaleUpperCase("tr")}</span>
);
