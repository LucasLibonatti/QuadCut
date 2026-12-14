import LegalPage, { LegalContact } from "@/components/layout/LegalPage";

export const metadata = { title: "Aviso Legal e DMCA" };

export default function CopyrightPage() {
  return (
    <LegalPage title="Aviso Legal e DMCA">
      <section>
        <h2>Direitos autorais</h2>
        <p>
          O QuadCut não hospeda, indexa ou armazena cópias de vídeos em seus
          servidores. Cada pessoa escolhe o que editar no próprio navegador. Para
          retirar uma publicação da internet, procure também a plataforma onde ela
          foi publicada.
        </p>
      </section>
      <section>
        <h2>Notificação e bloqueio técnico</h2>
        <p>
          Titulares de direitos, representantes autorizados, plataformas e
          autoridades, inclusive a ANPD, podem solicitar esclarecimentos ou o
          bloqueio de links e domínios na busca do QuadCut. Envie a notificação
          formal de direitos autorais (Notice and Takedown) ao canal institucional.
        </p>
        <LegalContact />
        <h2>O que incluir na mensagem</h2>
        <ul>
          <li>Identificação do titular e, quando aplicável, de quem o representa.</li>
          <li>Descrição da obra, URL pública ou domínio e motivo do pedido.</li>
          <li>Declaração de boa-fé sobre os fatos relatados e contato para resposta.</li>
        </ul>
        <p>Não anexe o vídeo. O link e a descrição bastam para iniciar a análise.</p>
      </section>
      <section>
        <h2>Prazo de análise</h2>
        <p>
          Analisamos as notificações com prioridade em até <strong>48 horas úteis</strong>.
          Podemos pedir esclarecimentos e, quando necessário, bloquear URLs,
          padrões de endereço ou domínios no serviço de leitura de links.
          O bloqueio no QuadCut não remove a publicação original.
        </p>
      </section>
    </LegalPage>
  );
}
