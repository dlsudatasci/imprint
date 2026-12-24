import { EyeIcon, EyeOffIcon } from "@/ui";

/** Shows or hides the password, inside the field. 44 px, so a finger can hit it. */
export default function PasswordToggle({ shown, onToggle }) {
  return (
    // eslint-disable-next-line react/forbid-elements -- sits inside Input's trailing slot, not a button of its own
    <button
      type="button"
      onClick={onToggle}
      aria-label={shown ? "Hide password" : "Show password"}
      className="-mr-2.5 flex h-11 w-11 items-center justify-center rounded-control text-muted transition-colors duration-300 hover:text-body focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
    >
      {shown ? <EyeOffIcon size={16} /> : <EyeIcon size={16} />}
    </button>
  );
}
