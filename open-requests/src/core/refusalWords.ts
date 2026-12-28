import type { Language } from './languages.ts'
import { wordList } from './phrases.ts'

type RefusalWords = {
  conjunctions: string
  beforeContent: string
  promises: string
  otherVerbs: string
  wordsOfDoubtOrDelay: string
  negation: string
  opensFrame: string
  cannot: string
  smallWords: string
  verbsOfPromising: string
  otherRefusals: string
}

export const REFUSAL_WORDS: Record<Language, RefusalWords> = {
  english: {
    conjunctions: wordList(`
      and but so if because while although though unless when or that which who whose what whatever whether as since once
      how where yet except
    `),
    beforeContent: 'that|if|whether|when',
    promises:
      "will|shall|ll|going\\s+to|you\\s+(?:get|have|receive)|(?:we|i)\\s+(?:get|send|confirm|give|bring|deliver|provide|answer|guarantee|promise)|reach(?:es)?|gets|arrives|comes|brings|sends|confirms|guarantees?",
    otherVerbs: 'is|are|has|have|was|were',
    wordsOfDoubtOrDelay: wordList(`
      doubt doubts problem problems trouble difficulty reason risk objection delay wait waiting later longer more than
      fail forget miss hesitate
    `),
    negation: 'not|never',
    opensFrame: '',
    cannot:
      "cannot|can't|can\\s+not|couldn't|could\\s+not|(?:nobody|no\\s+one)\\s+can|unable\\s+to|impossible\\s+to|not\\s+(?:yet\\s+)?(?:be(?:en)?\\s+)?(?:able|possible|in\\s+a\\s+position)\\s+to",
    smallWords: wordList('yet unfortunately currently now today also still really already it this you be'),
    verbsOfPromising:
      'confirm(?:ed)?|promised?|guaranteed?|say|said|tell|give|given|send|sent|provided?|deliver(?:ed)?|know|answer(?:ed)?|get|finish(?:ed)?|assure|ensure|make\\s+sure|check(?:ed)?',
    otherRefusals: [
      "(?:(?:do|does|did|is|are|was|were|has|have|had|will|would|could)\\s+not|\\p{L}{2,6}n't)\\s+(?:yet\\s+)?(?:be\\s+|been\\s+)?(?:arrived?|come|reach(?:ed)?|ready|here|there|done|finish(?:ed)?|completed?|sent|send|answer(?:ed)?|deliver(?:ed)?|received?|able\\s+to\\s+(?:send|deliver|answer|finish)|know|known|sure|certain|clear|promise|have|get)",
      "(?<!(?:never|not|n't)\\s+)failed\\s+to\\s+(?:send|deliver|answer|reply|finish|reach|provide)",
    ].join('|'),
  },
  german: {
    conjunctions: wordList(`
      und aber sondern oder damit dass ob weil da wenn falls obwohl während denn sobald nachdem seit wie was wer wann wo
    `),
    beforeContent: 'dass|ob|wann|wenn',
    promises:
      'wird|werden|werde|werdet|(?:bekommen|erhalten|kriegen|haben)\\s+sie|sie\\s+(?:bekommen|erhalten|kriegen)|(?:wir|ich)\\s+(?:schicken?|senden?|liefern?|bestätigen?|geben|gebe|garantieren?|versprechen|verspreche)|(?:schicken?|senden?|liefern?|bestätigen?|geben|gebe|garantieren?|versprechen|verspreche)\\s+(?:wir|ich)|kommt|trifft|erreicht',
    otherVerbs: 'ist|sind|hat|war|waren',
    wordsOfDoubtOrDelay: wordList(`
      problem probleme zweifel verzögerung grund warten später länger mehr als vergessen versäumen verpassen zögern nur
    `),
    negation: 'nicht|nie',
    opensFrame: 'kann|können|konnten?|könnten?|wird|werden|werde',
    cannot: 'nicht|kein\\p{L}{0,2}\\s+(?:\\p{L}+e[nrs]?\\s+)?(?:antwort|auskunft|termin|datum|zusage|auszug|ergebnis)',
    smallWords: wordList('leider noch derzeit momentan jetzt heute schon sicher ihnen es das'),
    verbsOfPromising:
      'bestätigen|versprechen|zusagen|sagen|garantieren|schicken|senden|liefern|nennen|geben|beantworten|klären|haben|bekommen|zusichern|antworten',
    otherRefusals:
      'nicht\\s+(?:angekommen|fertig|gekommen|eingetroffen|da|möglich|sicher|klar|bekannt|geschickt|in\\s+der\\s+lage)|(?:wissen|weiß)\\s+(?:wir\\s+|ich\\s+)?(?:leider\\s+)?(?:noch\\s+)?nicht',
  },
  french: {
    conjunctions: wordList(`
      et mais donc si s car ou afin que qu qui dont où quand lorsque lorsqu comme puisque puisqu parce dès alors quoique
    `),
    beforeContent: 'que|qu|si|s|quand',
    promises:
      '\\p{L}+(?:rons|rez|ront|ra|rai)|(?:vous\\s+)(?:avez|recevez|obtenez)|parvient|arrive|nous\\s+(?:vous\\s+)?(?:l[ea]?\\s+)?(?:envoyons|confirmons|donnons|garantissons|promettons)',
    otherVerbs: 'est|sont|a|ont|était',
    wordsOfDoubtOrDelay: wordList(`
      problème problèmes doute doutes difficulté mal souci retard raison risque attendre tard plus manquer oublier hésiter
      tarder
    `),
    negation: 'pas|jamais',
    opensFrame: '',
    cannot:
      "(?:ne\\s+|n')(?:(?:pouvons|peux|peut|pouvez|peuvent|pourrons|pourrai|pourra|pouvions)\\s+pas|(?:avons|ai|a)\\s+(?:malheureusement\\s+)?pas\\s+pu|(?:sommes|suis|est|serons|sera)\\s+pas\\s+(?:en\\s+mesure\\s+de|possible\\s+de))",
    smallWords: wordList('encore malheureusement vous nous le la les lui en l d'),
    verbsOfPromising:
      'confirmer|promettre|dire|garantir|envoyer|donner|répondre|assurer|livrer|transmettre|savoir|obtenir|fournir',
    otherRefusals: [
      "(?:ne\\s+|n')(?:est|sont|était|soit|soient|sera|seront|a|ont|ai|avons)\\s+(?:malheureusement\\s+)?pas\\s+(?:encore\\s+)?(?:été\\s+)?(?:arrivée?s?|prête?s?|parvenue?s?|reçue?s?|envoyée?s?|là|sûre?s?|certaine?s?)",
      "(?:ne\\s+|n')(?:aurons|aurez|aura|recevrons|recevrez|arrivera|savons|sais|sait)\\s+(?:malheureusement\\s+)?pas",
    ].join('|'),
  },
  spanish: {
    conjunctions: `${wordList(`
      y e pero si porque o u que quien cual cuyo donde cuando aunque pues ya mientras sino
    `)}|como(?!\\s+(?:muy\\s+tarde|máximo))`,
    beforeContent: 'que|si|cuándo|cuando',
    promises:
      '\\p{L}+(?:remos|rá|rán|ré)|recibe|llega|(?:le\\s+|lo\\s+)*(?:enviamos|confirmamos|garantizamos|prometemos|damos)|vamos\\s+a',
    otherVerbs: 'está|están|es|son|ha|han|hay|tiene',
    wordsOfDoubtOrDelay: wordList(`
      problema problemas duda dudas dificultad inconveniente retraso motivo riesgo esperar tarde más sólo solo olvidar
    `),
    negation: 'no|nunca',
    opensFrame: '',
    cannot:
      'no\\s+(?:(?:le|les|lo|la|se|nos)\\s+){0,2}(?:podemos|puedo|puede|pueden|podremos|podré|podrá|pudimos|pude|hemos\\s+podido|he\\s+podido|es\\s+posible|será\\s+posible)',
    smallWords: wordList('todavía aún ahora lamentablemente'),
    verbsOfPromising:
      '(?:confirmar|prometer|decir|garantizar|enviar|dar|asegurar|responder|contestar|entregar|saber|tener)\\p{L}{0,5}',
    otherRefusals: [
      'no\\s+(?:(?:le|les|lo|la|se|nos)\\s+){0,2}(?:ha|han|haya|hayan|hemos|está|esté|estaba|estará)\\s+(?:sido\\s+)?(?:llegado|list[oa]s?|recibido|enviad[oa]s?|terminad[oa]s?|segur[oa]s?|clar[oa])',
      'no\\s+(?:(?:le|les|lo|la|se|nos)\\s+){0,2}(?:llegó|llega|llegará|tendremos|tendrá|recibiremos|recibirá|sabemos|sé|sabe)',
    ].join('|'),
  },
  dutch: {
    conjunctions: wordList(`
      en maar dus als omdat of dat die wat wie waar wanneer zodat zodra terwijl hoewel want sinds om toen hoe
    `),
    beforeContent: 'dat|of|wanneer|als',
    promises:
      'zal|zullen|zult|krijgt|krijgen|ontvangt|(?:we|wij|ik)\\s+(?:sturen|stuur|bevestigen|bevestig|geven|geef|garanderen|garandeer|beloven|beloof)|(?:sturen|stuur|bevestigen|bevestig|geven|geef|garanderen|garandeer|beloven|beloof)\\s+(?:we|wij|ik)|komt|bereikt|u\\s+heeft|heeft\\s+u',
    otherVerbs: 'is|zijn|was|waren|hebben',
    wordsOfDoubtOrDelay: wordList(`
      probleem problemen twijfel twijfelen moeite vertraging reden wachten later langer meer dan vergeten alleen missen
    `),
    negation: 'niet|nooit',
    opensFrame: 'kan|kunnen|kon|konden|zal|zullen|zult',
    cannot: 'niet|geen\\s+(?:antwoord|datum|uittreksel|toezegging|zekerheid)',
    smallWords: wordList('helaas nog nu vandaag al zeker u het dit'),
    verbsOfPromising:
      'bevestigen|beloven|zeggen|garanderen|sturen|geven|leveren|beantwoorden|hebben|krijgen|ontvangen|toezeggen|noemen',
    otherRefusals:
      'niet\\s+(?:aangekomen|klaar|gekomen|verstuurd|zeker|duidelijk|bekend|mogelijk|in\\s+staat)|(?:weten|weet)\\s+(?:we\\s+|wij\\s+|ik\\s+)?(?:helaas\\s+)?(?:nog\\s+)?niet',
  },
  polish: {
    conjunctions: wordList(`
      i ale więc jeśli bo lub oraz aby że czy który która które którego którą kiedy gdy ponieważ jak co albo żeby choć a
    `),
    beforeContent: 'że|czy|kiedy|gdy',
    promises:
      'otrzyma(?:my|ją|m)?|dostan\\p{L}+|wyśl(?:emy|ę)|prześl(?:emy|ę)|potwierdz(?:imy|ę)|będ\\p{L}+|dotrze|dostarcz(?:ymy|ę)|gwarantuj\\p{L}+|obiecuj\\p{L}+|odpowi(?:emy|em)',
    otherVerbs: 'jest|są|był|była|było|ma|mają',
    wordsOfDoubtOrDelay: wordList(`
      problem problemu problemów wątpliwości kłopotu opóźnienia czekać później dłużej niż tylko zapomnimy
    `),
    negation: 'nie|nigdy',
    opensFrame: '',
    cannot:
      'nie\\s+(?:możemy|mogę|może|mogą|mogliśmy|mogłam|mogłem|będziemy\\s+mogli|jesteśmy\\s+w\\s+stanie|jest\\s+możliwe|udało\\s+(?:nam\\s+)?się|uda\\s+(?:nam\\s+)?się|da\\s+się)',
    smallWords: wordList('tego jeszcze państwu niestety nam na razie go jej ich to teraz dziś'),
    verbsOfPromising:
      'potwierdzić|obiecać|powiedzieć|zagwarantować|wysłać|przesłać|podać|odpowiedzieć|dostarczyć|zapewnić|dać',
    otherRefusals:
      'nie\\s+(?:dotarł[oay]?|dotarły|dotrze|wiemy|wiem|wiadomo|otrzymamy|otrzymają|dostaniemy|(?:jest|był[oay]?|będzie)\\s+(?:jeszcze\\s+)?(?:gotow\\p{L}+|pewne|jasne))',
  },
}
