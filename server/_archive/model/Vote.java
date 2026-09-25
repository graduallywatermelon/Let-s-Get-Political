package lgp.model;

public class Vote {

	public long id;
	public long billId;
	public String billRef;
	public long userId;
	public String username;
	public String choice;
	public String castAt;

	public boolean isAye() {
		return "AYE".equalsIgnoreCase(choice);
	}

	public String show() {
		return (isAye() ? "AYE" : "NAY") + " by " + username + " at " + castAt;
	}
}
