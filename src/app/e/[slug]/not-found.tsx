import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="noise grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <Logo className="justify-center" />
        <h1 className="mt-10 font-display text-3xl font-bold">Este evento não está ativo</h1>
        <p className="mt-3 text-zinc-400">O link pode estar desatualizado ou o DJ ainda não abriu os pedidos.</p>
        <Button asChild variant="outline" className="mt-8"><Link href="/">Voltar ao início</Link></Button>
      </div>
    </main>
  );
}
