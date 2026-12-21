// Mapa de Destinos das Minas, do Pântano e das Ruínas: marcas do conteúdo do servidor, pistas dos roteiros.
import type { DestinyStep } from '~/features/hero/composables/destinyMap';

export const REGION_DESTINY: Record<'mines' | 'swamp' | 'ruins' | 'salao', DestinyStep[]> = {
  mines: [
    {
      title: 'A mineira e o suporte',
      paths: [
        {
          mark: 'mineira-livre',
          label: 'Você disse que o suporte estava bom',
          hint: 'Um caminho em que a mineira não precisava refazer o suporte.',
        },
      ],
    },
    {
      title: 'O badalo',
      paths: [
        {
          mark: 'badalo-devolvido',
          label: 'O badalo voltou para casa',
          hint: 'Um caminho em que o badalo voltava para casa.',
        },
      ],
    },
    {
      title: 'O Livro de Inspeção',
      paths: [
        {
          mark: 'ordem-de-aldren',
          label: 'Você leu a ordem de Aldren',
          hint: 'Um caminho em que Dorn parava sozinho.',
        },
        {
          mark: 'livro-queimado',
          label: 'Você queimou o livro',
          hint: 'Um caminho em que o livro queimava.',
        },
      ],
    },
    {
      title: 'A Pedra Sem Fim',
      paths: [
        {
          mark: 'pedra-pronta',
          label: 'Você declarou a pedra pronta',
          hint: 'Um canto sem lamparinas, onde alguém ainda lixava.',
        },
      ],
    },
    {
      title: 'O Molde Partido',
      paths: [
        {
          mark: 'molde-gloin',
          label: 'Gloin leu o molde',
          hint: 'Algo que só a luz encontrava, atrás de uma bancada.',
        },
        { mark: 'molde-guardado', label: 'Você guardou o molde' },
      ],
    },
    {
      title: 'O cadinho',
      paths: [
        {
          mark: 'forja-apagada',
          label: 'A forja se apagou',
          hint: 'Uma forja que nunca se acende de novo.',
        },
      ],
    },
  ],
  swamp: [
    {
      title: 'O pedágio',
      paths: [
        {
          mark: 'fita-sapo',
          label: 'Você prometeu ao sapo',
          hint: 'Um caminho em que o sapo anotava uma promessa.',
        },
      ],
    },
    {
      title: 'O fogo-fátuo',
      paths: [
        {
          mark: 'chama-seguida',
          label: 'Você seguiu a chama',
          hint: 'Um caminho em que a chama chegava ao céu.',
        },
      ],
    },
    {
      title: 'A emboscada',
      paths: [
        {
          mark: 'emboscada-negociada',
          label: 'Os sapos baixaram as lanças',
          hint: 'Um caminho em que os sapos baixavam as lanças.',
        },
      ],
    },
    {
      title: 'Nara na margem',
      paths: [
        {
          mark: 'nara-resgatada',
          label: 'Nara saiu da lama',
          hint: 'Um caminho em que a batedora de lenço vermelho se levantava sozinha.',
        },
      ],
    },
    {
      title: 'A carta',
      paths: [
        {
          mark: 'carta-entregue',
          label: 'A carta chegou a Bram',
          hint: 'Um barqueiro que levava uma carta há três anos.',
        },
      ],
    },
    {
      title: 'A fita de Lio',
      paths: [
        {
          mark: 'fita-de-lio',
          label: 'Você encontrou a fita de Lio',
          hint: 'Algo que só a luz encontrava, entre as fitas.',
        },
      ],
    },
    {
      title: 'A fita de Korga',
      paths: [
        {
          mark: 'promessa',
          label: 'Korga prometeu de novo',
          hint: 'Um caminho em que Korga prometia de novo.',
        },
      ],
    },
    {
      title: 'As fitas penduradas',
      paths: [
        {
          mark: 'fitas-soltas',
          label: 'As fitas voaram',
          hint: 'Um caminho em que as fitas voavam todas de uma vez.',
        },
      ],
    },
  ],
  ruins: [
    {
      title: 'A armadura',
      paths: [
        {
          mark: 'armadura-lembrada',
          label: 'A armadura se ajoelhou',
          hint: 'Um caminho em que a armadura ajoelhava.',
        },
      ],
    },
    {
      title: 'A página arrancada',
      paths: [
        {
          mark: 'pagina',
          label: 'A crônica verdadeira voltou',
          hint: 'Um caminho em que a crônica verdadeira voltava ao lugar.',
        },
      ],
    },
    {
      title: 'O sino',
      paths: [
        {
          mark: 'sino-guardado',
          label: 'Você guardou o toque',
          hint: 'Um caminho em que o sino calava as penas.',
        },
      ],
    },
    {
      title: 'A canção de Ivo',
      paths: [
        {
          mark: 'cancao-verdade',
          label: 'Ivo cantou o que aconteceu',
          hint: 'Um caminho em que Ivo cantava o fim como ele foi.',
        },
        { mark: 'cancao-esperanca', label: 'Ivo cantou o que ainda pode acontecer' },
      ],
    },
    { title: 'O Escriba', paths: [{ mark: 'esquecer-aceito', label: 'Você aceitou esquecer' }] },
    {
      title: 'A Estátua com Rosto',
      paths: [
        {
          mark: 'rosto-de-lio',
          label: 'Você limpou o rosto',
          hint: 'Algo que só a luz encontrava, entre as estátuas.',
        },
      ],
    },
    {
      title: 'A Partitura do Coro',
      paths: [
        {
          mark: 'partitura-achada',
          label: 'Você achou a partitura',
          hint: 'Um caderno de música com a última pauta em branco.',
        },
      ],
    },
  ],
  salao: [
    {
      title: 'O estandarte',
      paths: [
        {
          mark: 'estandarte-levado',
          label: 'Você levou o estandarte',
          hint: 'Um caminho em que o estandarte voltava inteiro.',
        },
      ],
    },
    {
      title: 'A cadeira do espelho',
      paths: [
        {
          mark: 'nara-resgatada',
          label: 'Nara se levantou',
          hint: 'Um caminho em que Nara se levantava sem ninguém dizer nada.',
        },
        { mark: 'nara-fica', label: 'Você a deixou, com respeito' },
      ],
    },
    {
      title: 'Aldren conta',
      paths: [
        { mark: 'resposta-lio', label: 'Você veio buscar Lio' },
        { mark: 'resposta-aldren', label: 'Você veio buscar Aldren' },
      ],
    },
    {
      title: 'A Cadeira de Lio',
      paths: [
        {
          mark: 'manto-de-lio',
          label: 'Você levou o manto',
          hint: 'Algo que só a luz encontrava, ao lado da lareira.',
        },
      ],
    },
    {
      title: 'O fim',
      paths: [
        {
          mark: 'final-inteiro',
          label: 'O Cavaleiro Inteiro',
          hint: 'Um caminho em que Aldren ficava de armadura.',
        },
        {
          mark: 'final-rachado',
          label: 'O Cavaleiro Rachado',
          hint: 'Um caminho em que Lio era encontrado primeiro.',
        },
        {
          mark: 'final-desarmado',
          label: 'Aldren Desarmado',
          hint: 'Um caminho em que Aldren tirava o elmo sozinho.',
        },
      ],
    },
  ],
};
