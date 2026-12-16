import { serviceIcons } from '@bookme/ui/icons';
import type { Service } from '@bookme/contracts';

export function ServiceIcon({ icon }: { icon: Service['icon'] }) {
  return (
    <svg
      className="service-icon"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={serviceIcons[icon]} />
    </svg>
  );
}
