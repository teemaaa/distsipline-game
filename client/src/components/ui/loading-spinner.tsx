interface LoadingSpinnerProps {
  size?: "small" | "medium" | "large";
}

export default function LoadingSpinner({ size = "medium" }: LoadingSpinnerProps) {
  const sizeClass = {
    small: "w-4 h-4 border-2",
    medium: "w-8 h-8 border-3",
    large: "w-12 h-12 border-4",
  };

  return (
    <div className="flex justify-center items-center">
      <div
        className={`${sizeClass[size]} rounded-full border-t-primary border-solid border-gray-200 animate-spin`}
      ></div>
    </div>
  );
}
