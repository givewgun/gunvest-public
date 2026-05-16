export default function Loader({ text = 'Loading...' }) {
  return (
    <div className="flex items-center justify-center py-12 text-gray-500">
      <div className="text-center">
        <div className="animate-pulse text-2xl mb-2">&#x27F3;</div>
        <div className="text-sm">{text}</div>
      </div>
    </div>
  );
}
