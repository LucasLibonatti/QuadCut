import LegalPage, { LegalContact } from "@/components/layout/LegalPage";

export const metadata = { title: "Política de Privacidade" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Política de Privacidade">
      <section>
        <h2>Zero retenção de vídeos</h2>
        <p>
          O QuadCut não envia vídeos da sua Galeria aos nossos servidores. Para usar
          o editor, você não precisa criar conta nem informar nome, CPF, e-mail ou
          telefone. Não mantemos acervo ou histórico dos seus cortes.
        </p>
        <p>
          O FFmpeg.wasm faz o recorte 1:1, o ajuste de áudio e a conversão na memória
          do seu aparelho. Na exportação, removemos metadados de origem, como a
          localização GPS gravada pela câmera. Imagens, falas e textos visíveis no
          trecho escolhido permanecem no vídeo.
        </p>
      </section>
      <section>
        <h2>Quando você usa um link</h2>
        <p>
          O serviço recebe a URL pública para localizar a mídia. O navegador tenta
          ler o vídeo diretamente da rede de origem. Se isso falhar, nosso servidor
          pode repassar o vídeo ao aparelho em fluxo contínuo, sem guardar uma cópia.
          Nossos registros de operação incluem eventos como erros e tempos de
          resposta, sem o endereço IP do usuário ou a URL completa do vídeo.
        </p>
      </section>
      <section>
        <h2>Operadores internacionais</h2>
        <p>
          Para entregar o site e proteger o serviço de abusos, dados técnicos de
          conexão, como endereço IP, requisições HTTPS e tokens de verificação,
          podem transitar por infraestrutura nos Estados Unidos e em outros países.
          O artigo 33 da Lei Geral de Proteção de Dados (LGPD) estabelece as
          condições para transferências internacionais de dados pessoais.
        </p>
        <ul>
          <li><strong>Vercel Inc.</strong> hospeda o site e atende às requisições.</li>
          <li>
            <strong>Cloudflare Inc.</strong> protege a infraestrutura e verifica
            acessos automatizados via Turnstile na busca por link.
          </li>
          <li>
            <strong>RapidAPI</strong> encaminha o link público ao provedor que
            localiza o vídeo. A edição pela Galeria dispensa esse serviço.
          </li>
        </ul>
        <p>
          Esses prestadores podem manter registros técnicos conforme suas políticas
          e obrigações legais. O QuadCut não vende dados, cria perfis de comportamento
          ou usa cookies de publicidade.
        </p>
      </section>
      <section>
        <h2>O que fica no aparelho</h2>
        <p>
          No armazenamento local do navegador (localStorage), guardamos a versão dos
          Termos aceitos, o comando do bot e o perfil de compressão. O navegador pode
          manter em cache o programa de conversão para acelerar novos cortes. Você
          pode apagar essas preferências e o cache nas configurações de dados do site.
        </p>
        <p>
          Ao compartilhar, o editor tenta copiar o comando para a área de transferência.
          Você escolhe o aplicativo que receberá o arquivo. A partir daí, valem as
          regras de privacidade do destinatário e do aplicativo escolhido.
        </p>
      </section>
      <section>
        <h2>Seus direitos e contato</h2>
        <p>
          Para confirmar o tratamento de dados, pedir acesso, correção, informações
          sobre compartilhamento ou, quando aplicável, bloqueio ou exclusão, escreva
          ao canal institucional. Usaremos os dados da mensagem para atender ao pedido
          e cumprir obrigações legais. Evite enviar documentos ou anexos desnecessários.
        </p>
        <LegalContact />
        <p>
          <a href="https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm">
            Consulte os artigos 18 e 33 da LGPD
          </a>
        </p>
      </section>
    </LegalPage>
  );
}
