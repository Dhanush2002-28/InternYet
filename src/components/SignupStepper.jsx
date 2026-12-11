const STEPS = [
  { number: 1, label: "Google account" },
  { number: 2, label: "Profile" },
  { number: 3, label: "Payment" }
];

export default function SignupStepper({ currentStep }) {
  const progress = (currentStep - 1) / (STEPS.length - 1);

  return (
    <div className="signup-stepper" aria-label={`Registration step ${currentStep} of 3`}>
      <div className="signup-stepper-track" aria-hidden="true">
        <span style={{ transform: `scaleX(${progress})` }} />
      </div>
      <ol>
        {STEPS.map((step) => {
          const complete = step.number < currentStep;
          const active = step.number === currentStep;
          return (
            <li
              key={step.number}
              className={`signup-step${active ? " active" : ""}${complete ? " complete" : ""}`}
              aria-current={active ? "step" : undefined}
            >
              <span className="signup-step-number">{complete ? "✓" : step.number}</span>
              <span className="signup-step-label">{step.label}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
