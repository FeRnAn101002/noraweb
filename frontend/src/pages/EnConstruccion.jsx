// Marcador para los módulos que se construyen en los siguientes sprints
export default function EnConstruccion({ titulo, sprint, puntos = [] }) {
  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-dashed border-choclo-500 bg-white p-8">
      <p className="text-sm font-medium text-choclo-700">{sprint}</p>
      <h1 className="mt-1 text-2xl font-semibold">{titulo}</h1>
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
