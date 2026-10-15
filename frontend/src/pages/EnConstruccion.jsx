// Marcador para los módulos que se construyen en los siguientes sprints
export default function EnConstruccion({ titulo, sprint, puntos = [] }) {
  return (
    <div className="mx-auto max-w-2xl rounded-none border border-dashed border-ink bg-white p-8">
      <p className="text-sm font-medium text-ink">{sprint}</p>
      <h1 className="mt-1 text-4xl">{titulo}</h1>
      {puntos.length > 0 && (
        <ul className="mt-4 list-disc space-y-1 pl-5 text-stone-600">
          {puntos.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
