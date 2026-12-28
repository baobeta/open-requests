import type { Language } from './languages.ts'

type EventWords = {
  before: string
  until: string
  meetings: string
  otherEvents: string
  wholePhrases: string
  onlyWithPromise: string
  promisesToReader: string
}

export const EVENTS: Record<Language, EventWords> = {
  english: {
    before: 'before|ahead\\s+of|prior\\s+to|(?:in\\s+(?:due\\s+)?time|on\\s+time|ready)\\s+for',
    until: '(?:by|within|meet|keep|(?:no|not)\\s+later\\s+than)\\s+(?:the|your|this|that|their|his|her|its|any)|until|till',
    meetings: 'meetings?|deadlines?|appointments?|(?:due\\s+)?dates?|hearings?|sessions?|conferences?',
    otherEvents:
      'committees?|boards?|council|decisions?|votes?|calls?|visits?|events?|tender|submission|presentations?|handover|signing|closing|review|start|opening',
    wholePhrases:
      'in\\s+(?:(?:good|due)\\s+)?time|on\\s+time|on\\s+schedule|(?:by|before)\\s+then|by\\s+the\\s+time\\s+(?:of|your?)|before\\s+you\\s+(?:\\p{L}+\\s+)?(?:meet|decide|vote|need|submit|present|sign)|when\\s+(?:it|they|you|(?:the|your)\\s+(?:\\p{L}+\\s+){1,3})\\s*meets?|(?:not|never)\\s+miss\\s+(?:the|your)\\s+(?:\\p{L}+\\s+)?(?:deadline|meeting|date)',
    onlyWithPromise:
      '(?:for|at|by)(?=\\s+(?:the|your|this|that|their|his|her|its|our)\\s)|the\\s+day\\s+of',
    promisesToReader:
      "(?:will|shall|(?:you|we|i)'ll|can|going\\s+to|sure\\s+to|expect\\s+to|hope\\s+to)\\s+(?:\\p{L}+\\s+){0,2}(?:have|get(?!\\s+back)|receive|send|confirm|give|bring|deliver|provide|reach|arrive|be\\s+(?:there|with\\s+you|in\\s+your))|you\\s+(?:get|receive|have\\s+(?:it|the|your|all|everything))|(?:we|i)\\s+(?:send|confirm|give|bring|deliver|provide)|reaches|gets\\s+to\\s+you|make\\s+sure|guarantee|ensure|promise|count\\s+on|rely\\s+on|rest\\s+assured",
  },
  german: {
    before: '(?:(?:noch|rechtzeitig|pünktlich)\\s+)?vor|bevor|ehe|(?:rechtzeitig|pünktlich)\\s+(?:zu|zum|zur|für)',
    until: 'bis|innerhalb|binnen|spätestens',
    meetings:
      '\\p{L}{0,30}(?:sitzung|termin|besprechung|versammlung|tagung|frist|gespräch|konferenz|stichtag)(?:e[ns]?|s)?|frist(?:ende|ablauf)|\\p{L}{0,30}treffens?|meetings?|deadlines?|datum',
    otherEvents:
      '\\p{L}{0,30}(?:ausschuss(?:es)?|gremiums?|vorstand(?:e?s)?|rat(?:e?s)?|kommission|entscheidung|abstimmung|beschluss(?:es)?|besuch(?:e?s)?|einreichung|abgabe|präsentation|übergabe|ausschreibung|beginns?)|anruf|telefonat|unterschrift',
    wholePhrases:
      'rechtzeitig|pünktlich|fristgerecht|fristgemäß|termingerecht|termingemäß|frist\\s+ein(?:halten|zuhalten)?|bevor\\s+sie\\s+(?:\\p{L}+\\s+){0,3}(?:entscheiden|tagen|treffen|abstimmen|brauchen|benötigen|einreichen|unterschreiben)',
    onlyWithPromise:
      'für|in(?=\\s+ihrer\\s)|zu\\s+(?:ihre[mrn]|der|dem)|zu[mr](?!\\s+(?:\\p{L}+\\s+)?(?:\\p{L}*termin|\\p{L}*frist))|bei|am\\s+tag',
    promisesToReader:
      '(?:bekommen|erhalten|kriegen|haben)\\s+sie\\s+(?:es|ihn|die|den|das|alles)|sie\\s+(?:bekommen|erhalten|kriegen)|(?:bekommen|erhalten|kriegen)\\s+sie|(?:wir|ich)\\s+(?:schicken?|senden?|liefern?|bestätigen?)|(?:schicken?|senden?|liefern?|bestätigen?)\\s+(?:wir|ich)|(?:wird|werden|werde)\\s+(?:\\p{L}+\\s+){0,8}(?:haben|bekommen|erhalten|schicken|senden|liefern|bestätigen|vorliegen|da\\s+sein)|liegt\\s+ihnen|garantieren?|versprechen|verspreche',
  },
  french: {
    before: 'avant(?!\\s+de\\s)|(?:à\\s+temps|prête?s?)\\s+pour',
    until: "d'ici|jusqu'(?:à|au|aux)",
    meetings: 'réunions?|échéances?|délais?|dates?|rendez-vous|séances?|assemblées?|audiences?|conférences?',
    otherEvents:
      "comités?|commissions?|conseil|décisions?|vote|visites?|appel\\s+d'offres|présentation|signature|dépôt|remise|début",
    wholePhrases:
      'à\\s+temps|dans\\s+les\\s+temps|dans\\s+(?:les?|vos|votre)\\s+délais?|en\\s+temps\\s+(?:voulu|utile)|ponctuellement|respecter\\p{L}{0,4}\\s+(?:les?|vos|votre)\\s+délais?|avant\\s+que\\s+vous\\s+(?:\\p{L}+\\s+){0,2}(?:réunissiez|décidiez|soumettiez|signiez)',
    onlyWithPromise:
      'pour|à|lors\\s+de|(?:le|au)\\s+jour\\s+(?:de|du)',
    promisesToReader:
      '(?:aur|recevr|obtiendr|enverr|confirmer|donner|transmettr|livrer|parviendr|arriver)(?:ons|ez|ont|a|ai)|vous\\s+recevez|garantissons|promettons',
  },
  spanish: {
    before: 'antes\\s+(?:del?|que)|(?:a\\s+tiempo|list[oa]s?)\\s+para',
    until: 'hasta(?!\\s+la\\s+fecha(?!\\s+del?\\s))|dentro\\s+del?',
    meetings: 'reuni(?:ón|ones)|plazos?|fechas?|citas?|sesi(?:ón|ones)|audiencias?|juntas?|asambleas?|conferencias?',
    otherEvents:
      'comités?|comisión|consejo|decisi(?:ón|ones)|votación|visitas?|llamadas?|licitación|presentación|firma|entrega|inicio',
    wholePhrases:
      'a\\s+tiempo|puntualmente|en\\s+plazo|para\\s+entonces|cumplir\\p{L}{0,4}\\s+(?:con\\s+)?(?:el|su)\\s+plazo|antes\\s+de\\s+que\\s+(?:\\p{L}+\\s+){0,2}(?:reúnan?|decidan?|necesiten?|presenten?|voten?|firmen?)',
    onlyWithPromise:
      'para|en|el\\s+día\\s+del?',
    promisesToReader:
      '(?:tendr|recibir|enviar|confirmar|llegar|dar|entregar|mandar)(?:emos|á|án|é)|(?:usted|ustedes)\\s+reciben?|enviamos|confirmamos|garantizamos|prometemos',
  },
  dutch: {
    before: 'vóór|voordat|voorafgaand\\s+aan|(?:op\\s+tijd|tijdig|klaar)\\s+voor',
    until:
      '(?<!(?<!\\p{L})(?:dank|bedankt|excuses|sorry|nodig)\\s+(?:\\p{L}{1,20}\\s+){0,2}|(?<!\\p{L})(?:belangrijk|dringend)\\s+(?:(?:dit|het|dat)\\s+is\\s+)?)voor(?!\\s+het\\s+missen)|tegen|tot|binnen|uiterlijk',
    meetings:
      '\\p{L}{0,30}(?:vergadering(?:en)?|bijeenkomst(?:en)?|termijn(?:en)?|afspraak|zitting(?:en)?|overleg|gesprek)|meetings?|deadlines?|datum',
    otherEvents:
      '\\p{L}{0,30}commissie|comité|bestuur|raad|besluit|beslissing|stemming|bezoek|presentatie|aanbesteding|ondertekening|oplevering|begin|start',
    wholePhrases:
      'op\\s+tijd|tijdig|(?:tegen|voor)\\s+die\\s+tijd|halen\\s+(?:de|uw)\\s+(?:deadline|termijn)|voordat\\s+u\\s+(?:\\p{L}+\\s+){0,3}(?:vergadert|beslist|nodig|indient|stemt|tekent)',
    onlyWithPromise:
      'bij|op|tijdens|op\\s+de\\s+dag\\s+van',
    promisesToReader:
      '(?:u\\s+)?(?:krijgt|ontvangt)|(?:zal|zullen|zult)\\s+(?:\\p{L}+\\s+){0,8}(?:hebben|krijgen|ontvangen|sturen|bevestigen)|(?:we|wij|ik)\\s+(?:sturen|stuur|bevestigen|bevestig)|(?:sturen|stuur|bevestigen|bevestig)\\s+(?:we|wij|ik)|garanderen|beloven',
  },
  polish: {
    before: '(?:na\\s+czas\\s+)?przed|zanim',
    until: 'do',
    meetings:
      '(?:spotkani|posiedzeni|zebrani)(?:e|a|em|u)|termin(?:u|em|ie|y|ów)?|narad(?:y|ą|zie)|konferencj(?:i|ą)|rozpraw(?:y|ą)',
    otherEvents:
      'komitet(?:u|em)?|komisj(?:a|i|ą)|zarząd(?:u|em)?|rad(?:a|y|ą)|decyzj(?:i|ą)|głosowani(?:a|em)|wizyt(?:y|ą)|rozmow(?:y|ą)|przetarg(?:u|iem)|prezentacj(?:i|ą)|podpisani(?:a|em)|rozpoczęci(?:a|em)',
    wholePhrases:
      'na\\s+czas|w\\s+terminie|terminowo|punktualnie|w\\s+porę|do\\s+tego\\s+czasu|dotrzym\\p{L}{1,5}\\s+(?:państwa\\s+)?terminu|zanim\\s+(?:\\p{L}+\\s+){0,3}(?:spotka|zdecyduj|podejm|złoż)\\p{L}{1,5}',
    onlyWithPromise:
      'na|podczas|w\\s+dniu',
    promisesToReader:
      'otrzyma(?:ją|my)?|dostan(?:ą|ie)|wyśl(?:emy|ę)|prześl(?:emy|ę)|dostarcz(?:ymy|ę)|potwierdz(?:imy|ę)|dotrze|gwarantujemy|obiecujemy|będą\\s+(?:państwo\\s+)?mieć',
  },
}
