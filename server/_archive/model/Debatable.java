package lgp.model;

public abstract class Debatable {

	public abstract String debatableRef();

	public abstract String debatableTitle();

	public abstract String debatableKind();

	public abstract long debatableId();

	public String debateHeader() {
		return debatableRef() + " - " + debatableTitle();
	}

	public String standingNote() {
		return "Anyone may post here. Sign it with a standing or stay as A citizen.";
	}
}
