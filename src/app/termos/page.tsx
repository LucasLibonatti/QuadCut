import LegalPage from "@/components/layout/LegalPage";

export const metadata = { title: "Termos de Uso" };

export default function TermsPage() {
  return (
    <LegalPage title="Termos de Uso">
      <section>
        <h2>O que o QuadCut faz</h2>
        <p>
          O QuadCut é uma ferramenta gratuita para recortar vídeos curtos em formato
          quadrado (1:1), com ou sem som. O editor usa WebAssembly para processar o
          vídeo na memória do navegador do seu celular ou computador.
        </p>
      </section>
      <section>
        <h2>Seu compromisso ao editar</h2>
        <p>
          Você se responsabiliza pela escolha, edição e compartilhamento dos vídeos.
          Ao usar o estúdio, declara que a obra é sua, está em domínio público ou tem
          licença ou autorização para o uso pretendido. Se recorrer à exceção de cópia
          privada, limite-se a pequenos trechos para uso pessoal, privado e sem fins
          comerciais, nas condições previstas em lei.
        </p>
        <p>
          Um link público por si só não autoriza a reutilização da obra. Respeite os
          termos da plataforma de origem e os direitos de quem aparece na gravação.
        </p>
        <a href="https://www.planalto.gov.br/ccivil_03/leis/l9610.htm">
          Lei de Direitos Autorais (Lei nº 9.610/1998)
        </a>
      </section>
      <section>
        <h2>Condutas proibidas</h2>
        <ul>
          <li>Violar direitos autorais, de marca, de imagem ou de voz de terceiros.</li>
          <li>
            Acessar perfis privados, contornar login, assinatura, restrições de acesso
            ou mecanismos de proteção de conteúdo (DRM).
          </li>
          <li>
            Processar conteúdo ilícito, difamatório, abusivo ou que viole o Estatuto
            da Criança e do Adolescente (ECA).
          </li>
          <li>Usar robôs ou coleta automatizada abusiva contra o serviço.</li>
        </ul>
      </section>
      <section>
        <h2>Seus arquivos e os limites do serviço</h2>
        <p>
          O QuadCut não mantém biblioteca, histórico ou backup dos vídeos. Ao iniciar
          outro vídeo ou fechar a aba, o navegador descarta a sessão de edição. Para
          guardar o resultado, baixe o MP4 antes de sair.
        </p>
        <p>
          A leitura opcional de links públicos aceita vídeos de até 35 MB. Cotas
          diárias ou mensais e manutenções podem interromper esse recurso sem aviso
          prévio. A edição pela Galeria continua disponível, sem cota de uso, para
          arquivos de até 120 MB e formatos compatíveis com o aparelho.
        </p>
      </section>
      <section>
        <h2>Independência e marcas</h2>
        <p>
          O QuadCut é um software independente e não possui qualquer vínculo
          societário, comercial, patrocínio ou endosso por parte do WhatsApp,
          Meta Platforms Inc. (Instagram), TikTok, ByteDance Ltd., X Corp. (Twitter),
          YouTube, Google LLC, Kwai ou Reddit Inc. Todas as marcas citadas pertencem
          aos seus respectivos titulares.
        </p>
      </section>
    </LegalPage>
  );
}
