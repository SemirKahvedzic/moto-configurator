export default function ConfiguratorLoading() {
  return (
    <div className="flex min-h-dvh flex-col bg-background" aria-busy="true" aria-label="Loading configurator">
      <div className="h-14 border-b border-studio-border bg-studio" />
      <div className="flex flex-1 flex-col lg:flex-row">
        <div className="studio-gradient h-[68vw] max-h-[560px] min-h-[300px] animate-pulse lg:h-auto lg:max-h-none lg:flex-1" />
        <aside className="flex flex-col gap-4 p-5 lg:w-[34%] lg:min-w-[380px] lg:max-w-[520px] lg:border-l">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="h-12 animate-pulse rounded-lg bg-muted" />
          ))}
        </aside>
      </div>
    </div>
  );
}
