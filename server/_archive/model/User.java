package lgp.model;

public class User {

	public long id;
	public String username;
	public String displayName;
	public String standing;
	public String joinedAt;
	public boolean admin;

	public User() {
	}

	public User(long id, String username, String displayName, String standing, String joinedAt, boolean admin) {
		this.id = id;
		this.username = username;
		this.displayName = displayName;
		this.standing = standing;
		this.joinedAt = joinedAt;
		this.admin = admin;
	}

	public String label() {
		if (standing == null || standing.isBlank()) {
			return displayName;
		}
		return displayName + " (" + standing + ")";
	}

	public String nameForDebate() {
		if (standing == null || standing.isBlank()) {
			return "A citizen";
		}
		return standing;
	}
}
