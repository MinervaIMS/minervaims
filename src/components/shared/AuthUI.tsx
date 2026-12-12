import { ButtonHTMLAttributes, forwardRef, InputHTMLAttributes, ReactNode, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

/* ---------------- Tokens (mirror prompt) ---------------- */
const NAVY = '#1F0F4D';
const INK = '#141414';
const HAIRLINE = '#E0E0E0';
/* Step 131 (D10): what outlines a field must stand out from the white card
   (3.3:1, WCAG 1.4.11); the light hairline (1.3:1) stays for dividers. */
const FIELD_EDGE = '#8E8E8E';
const MUTED = '#666666';
const ERROR = '#B23B3B';
const GREY = '#F2F2F2';

/* ---------------- Field ---------------- */
interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
}

export const AuthField = forwardRef<HTMLInputElement, FieldProps>(
  ({ label, error, hint, id, className, ...rest }, ref) => {
    return (
      <div className="mb-5">
        <label
          htmlFor={id}
          className="font-body block mb-2"
          style={{ fontSize: '12.5px', color: INK, letterSpacing: '0.02em' }}
        >
          {label}
        </label>
        <input
          ref={ref}
          id={id}
          // Step 130: an address field never capitalises or corrects what
          // is typed, and opens the phone's email keyboard (WCAG 3.3, 1.3.5).
          {...(rest.type === 'email' ? { autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false, inputMode: 'email' as const } : {})}
          {...rest}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-note` : undefined}
          className={`font-body w-full ${className ?? ''}`}
          style={{
            border: `1px solid ${error ? ERROR : FIELD_EDGE}`,
            borderRadius: 0,
            padding: '11px 13px',
            fontSize: '14.5px',
            color: INK,
            background: '#fff',
            outline: 'none',
            transition: 'border-color .15s ease',
          }}
          onFocus={(e) => {
            if (!error) e.currentTarget.style.borderColor = NAVY;
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            if (!error) e.currentTarget.style.borderColor = FIELD_EDGE;
            rest.onBlur?.(e);
          }}
        />
        {error ? (
          <p id={`${id}-note`} className="font-body mt-1.5" style={{ fontSize: '12.5px', color: ERROR }}>
            {error}
          </p>
        ) : hint ? (
          <p id={`${id}-note`} className="font-body mt-1.5" style={{ fontSize: '12.5px', color: MUTED }}>
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);
AuthField.displayName = 'AuthField';

/* ---------------- PasswordField (show/hide) ---------------- */
interface PasswordFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  error?: string;
  hint?: string;
}

export const AuthPasswordField = forwardRef<HTMLInputElement, PasswordFieldProps>(
  ({ label, error, hint, id, ...rest }, ref) => {
    const [show, setShow] = useState(false);
    return (
      <div className="mb-5">
        <label
          htmlFor={id}
          className="font-body block mb-2"
          style={{ fontSize: '12.5px', color: INK, letterSpacing: '0.02em' }}
        >
          {label}
        </label>
        <div className="relative">
          <input
            ref={ref}
            id={id}
            type={show ? 'text' : 'password'}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            {...rest}
            aria-invalid={error ? true : undefined}
            aria-describedby={error || hint ? `${id}-note` : undefined}
            className="font-body w-full"
            style={{
              border: `1px solid ${error ? ERROR : FIELD_EDGE}`,
              borderRadius: 0,
              padding: '11px 42px 11px 13px',
              fontSize: '14.5px',
              color: INK,
              background: '#fff',
              outline: 'none',
            }}
            onFocus={(e) => {
              if (!error) e.currentTarget.style.borderColor = NAVY;
              rest.onFocus?.(e);
            }}
            onBlur={(e) => {
              if (!error) e.currentTarget.style.borderColor = FIELD_EDGE;
              rest.onBlur?.(e);
            }}
          />
          {/* Step 130: reachable with the keyboard (it used to be taken out of
              the tab order) and a 32 pixel target around the same icon, in
              the same place (WCAG 2.1.1, 2.5.8). */}
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? 'Hide password' : 'Show password'}
            aria-pressed={show}
            className="absolute top-1/2 -translate-y-1/2 p-2"
            style={{ right: '4px', color: MUTED }}
          >
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        {error ? (
          <p id={`${id}-note`} className="font-body mt-1.5" style={{ fontSize: '12.5px', color: ERROR }}>
            {error}
          </p>
        ) : hint ? (
          <p id={`${id}-note`} className="font-body mt-1.5" style={{ fontSize: '12.5px', color: MUTED }}>
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);
AuthPasswordField.displayName = 'AuthPasswordField';

/* ---------------- Primary / Secondary / Grey buttons ---------------- */
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'outline' | 'grey';
  block?: boolean;
}

export function AuthButton({
  variant = 'primary',
  block = true,
  className = '',
  style,
  children,
  disabled,
  ...rest
}: ButtonProps) {
  const base = {
    fontFamily: "'Times New Roman', Times, Georgia, serif",
    fontSize: '15px',
    letterSpacing: '0.01em',
    padding: '12px 18px',
    border: '1px solid',
    borderRadius: 0,
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.55 : 1,
    transition: 'background-color .15s ease, color .15s ease, border-color .15s ease',
    width: block ? '100%' : 'auto',
  } as const;

  const palettes = {
    primary: { background: NAVY, color: '#fff', borderColor: NAVY },
    outline: { background: '#fff', color: NAVY, borderColor: NAVY },
    grey: { background: GREY, color: INK, borderColor: HAIRLINE },
  } as const;

  const hover = {
    primary: { background: '#fff', color: NAVY, borderColor: NAVY },
    outline: { background: NAVY, color: '#fff', borderColor: NAVY },
    grey: { background: '#e8e8e8', color: INK, borderColor: '#d4d4d4' },
  } as const;

  return (
    <button
      {...rest}
      disabled={disabled}
      className={className}
      style={{ ...base, ...palettes[variant], position: 'relative', ...style }}
      onMouseEnter={(e) => {
        if (disabled) return;
        Object.assign(e.currentTarget.style, hover[variant]);
        rest.onMouseEnter?.(e);
      }}
      onMouseLeave={(e) => {
        if (disabled) return;
        Object.assign(e.currentTarget.style, palettes[variant]);
        rest.onMouseLeave?.(e);
      }}
    >
      {/* NO SPECULAR BORDER. The primary action used to carry an animated
          WebGL streak that traced its outline, and the outline it traced was
          a ROUNDED rectangle: `sdRoundedRect` with a non-zero radius, over a
          button whose own corners are square, on a canvas inset by -20px so
          it painted twenty pixels PAST every edge. At each corner the two
          shapes disagreed, and the mismatch showed as a dark navy wedge
          sitting outside the button on the white card - most visibly on
          "Sign In", which is the first thing anybody signing in looks at.

          The animation is gone rather than re-fitted. It was decoration on
          the one control a visitor must be able to trust, it cost a WebGL
          context on three separate pages, and the button already has the
          site's own language: navy fill, square corners, an inversion on
          hover. Nothing about that changes here. */}
      <span style={{ position: 'relative', zIndex: 2 }}>{children}</span>
    </button>
  );
}

/* ---------------- Inline link (centred footer link) ---------------- */
export function AuthLink({ children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className="font-body"
      style={{
        background: 'transparent',
        border: 'none',
        padding: 0,
        color: NAVY,
        fontSize: '13.5px',
        textDecoration: 'underline',
        textUnderlineOffset: '3px',
        cursor: 'pointer',
      }}
    >
      {children}
    </button>
  );
}

/* ---------------- Error banner ---------------- */
export function AuthErrorBanner({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="font-body mb-5"
      style={{
        border: `1px solid ${ERROR}`,
        background: 'rgba(178,59,59,0.06)',
        color: ERROR,
        padding: '11px 13px',
        fontSize: '13.5px',
        lineHeight: 1.5,
      }}
    >
      {children}
    </div>
  );
}

/* ---------------- Numbered step list ---------------- */
interface StepsProps {
  items: ReactNode[];
}
export function AuthSteps({ items }: StepsProps) {
  return (
    <ol className="font-body mb-6" style={{ counterReset: 'st', listStyle: 'none', padding: 0, margin: '0 0 24px' }}>
      {items.map((item, i) => (
        <li
          key={i}
          style={{
            display: 'grid',
            gridTemplateColumns: '28px 1fr',
            gap: '12px',
            alignItems: 'start',
            marginBottom: '12px',
            color: INK,
            fontSize: '13.5px',
            lineHeight: 1.55,
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '24px',
              height: '24px',
              border: `1px solid ${NAVY}`,
              color: NAVY,
              fontFamily: "'Times New Roman', Times, Georgia, serif",
              fontSize: '13px',
            }}
          >
            {i + 1}
          </span>
          <span style={{ color: MUTED }}>{item}</span>
        </li>
      ))}
    </ol>
  );
}

/* ---------------- Emphasis inside a step ---------------- */
/**
 * The one or two words in a step that a worried reader needs to see without
 * reading the sentence.
 *
 * Steps are set in the muted grey, which is right for a supporting line and
 * wrong for the fact that carries it: a person who has not received the email
 * is scanning for "how long" and "where else to look". This lifts those words
 * to the ink colour at a heavier weight, which is enough to be found at a
 * glance and not enough to break the paragraph.
 */
export function AuthEmphasis({ children }: { children: ReactNode }) {
  return <strong style={{ color: INK, fontWeight: 600 }}>{children}</strong>;
}

/**
 * The delivery-delay guidance shown on every "confirm your email" screen.
 *
 * ONE DEFINITION, BOTH SCREENS. The application flow and the account flow
 * send the same message through the same provider and wait exactly as long,
 * so they say the same thing in the same words; keeping the sentences here
 * means they cannot drift apart later.
 *
 * "A minute or two" was optimistic, and somebody who has waited three minutes
 * with an empty inbox concludes the form is broken and starts again. The
 * window is stated honestly, and the two words that answer the worry - how
 * long, and where else to look - are the ones set in ink.
 */
export function EmailDeliverySteps() {
  return (
    <AuthSteps
      items={[
        <>Please allow up to <AuthEmphasis>five minutes</AuthEmphasis> for the email to arrive. A delay does not mean anything has gone wrong.</>,
        <>No email? Check your <AuthEmphasis>spam</AuthEmphasis> or promotions folder before asking for another one.</>,
      ]}
    />
  );
}

export const AUTH_TOKENS = { NAVY, INK, HAIRLINE, MUTED, ERROR, GREY };
