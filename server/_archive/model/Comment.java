package lgp.model;

public class Comment {

	public long id;
	public String targetType;
	public long targetId;
	public long userId;
	public String author;
	public String standing;
	public String body;
	public String postedAt;

	public boolean isSystem() {
		return userId == 0;
	}

	public String render() {
		String who = isSystem() ? "THE FLOOR" : author;
		return "- " + who + " (" + postedAt + "): " + body;
	}
}
