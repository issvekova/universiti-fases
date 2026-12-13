import type { Person } from "@/types";

export type Gender = "male" | "female";
// Explicit administrator input takes precedence. Legacy cards can use names;
// ambiguous names stay unknown and are never mixed into either answer pool.
export function personGender(
  person: Pick<Person, "gender" | "first_name" | "patronymic">,
): Gender | null {
  if (person.gender === "male" || person.gender === "female")
    return person.gender;
  const patronymic = person.patronymic.trim().toLowerCase();
  if (/(вна|чна)$/.test(patronymic)) return "female";
  if (/(вич|ьич)$/.test(patronymic)) return "male";
  const name = person.first_name.trim().toLowerCase().replaceAll("ё", "е");
  if (
    "александр алексей андрей антон артем артур борис вадим валентин валерий василий виктор виталий владимир владислав вячеслав георгий глеб григорий данила даниил денис динар дмитрий евгений егор иван игорь илья кирилл константин лев леонид максим марк матвей михаил никита николай олег павел петр роман руслан семен сергей станислав степан тимофей тимур федор юрий ярослав"
      .split(" ")
      .includes(name)
  )
    return "male";
  if (
    "александра алина алиса алла анастасия ангелина анна арина валентина валерия варвара вера вероника виктория галина дарья диана евгения екатерина елена елизавета жанна зоя инна ирина карина кристина ксения лариса лидия любовь людмила маргарита марина мария марфа милана надежда наталья наталия николь нина оксана олеся ольга полина светлана софия софья таисия тамара татьяна ульяна юлия яна"
      .split(" ")
      .includes(name)
  )
    return "female";
  return null;
}
